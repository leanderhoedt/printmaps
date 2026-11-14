import { publicDb } from "@/lib/db/pool"
import { derivativeWidths, readDerivative } from "@/lib/media/names"
import { readStored } from "@/lib/media/store"

// Ticket 54 (FR-016; docs/03 "Expired media rights"): an approved image's public derivative. The database is asked on
// every request (public_media_file: approved, allowed on the profile, rights recorded, listing published, nothing
// erased), so a takedown stops delivery at once; shared caches keep a copy five minutes at most. Only the derivative
// names the approval wrote are served (the original stays private), never sniffed, and sandboxed when opened alone.
const MAX_AGE = 300

const notFound = () =>
  new Response(null, {
    status: 404,
    headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" },
  })

export async function GET(_: Request, { params }: RouteContext<"/media/[file]">) {
  const wanted = readDerivative((await params).file)
  if (!wanted) return notFound()
  let width: number | null | undefined
  try {
    const { rows } = await publicDb().query<{ width: number | null }>(
      "select public.public_media_file($1) as width",
      [wanted.id],
    )
    width = rows[0]?.width
  } catch {
    // The rights cannot be checked: nothing is served, and nothing about why (as Proxy's answer, ADR-0007).
    return new Response(null, {
      status: 503,
      headers: { "cache-control": "no-store", "retry-after": "60" },
    })
  }
  if (!width || !derivativeWidths(width).includes(wanted.width)) return notFound()
  let bytes: Buffer
  try {
    bytes = await readStored("public", `${wanted.id}-${wanted.width}.webp`)
  } catch {
    return notFound() // no store here, or the file is gone with its record
  }
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": "image/webp",
      "cache-control": `public, max-age=${MAX_AGE}, s-maxage=${MAX_AGE}`,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "content-disposition": "inline",
    },
  })
}
