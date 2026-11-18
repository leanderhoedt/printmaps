import { publicDb } from "@/lib/db/pool"
import { derivativeWidths, readDerivative } from "@/lib/media/names"
import { readStored } from "@/lib/media/store"
import { report } from "@/lib/monitoring"

// Ticket 54 (FR-016; docs/03 "Expired media rights"): an approved image's public derivative. The database is asked on
// every request (public_media_file: approved, allowed on the profile, rights recorded, listing published, nothing
// erased), so a takedown stops delivery at once. Never stored by a browser, a CDN or a proxy (`private, no-store`, owner
// 2026-11-15, ADR-0011): a URL obtained before a takedown answers 404 afterwards. Only the derivative names the
// approval wrote are served (the original stays private), never sniffed, and sandboxed when opened alone.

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
  } catch (error) {
    // Gone with its record: the same 404 as any unknown file. The store not answering: an outage, said as such (503,
    // as the database's), logged by its code only.
    if ((error as { code?: string }).code === "ENOENT") return notFound()
    report({ event: "store_unavailable", code: (error as { code?: string }).code ?? "error" })
    return new Response(null, {
      status: 503,
      headers: { "cache-control": "no-store", "retry-after": "60" },
    })
  }
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": "image/webp",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "content-disposition": "inline",
    },
  })
}
