import { staffSession } from "@/lib/auth/staff"
import { readSocialQuery, socialFileName, socialImage } from "@/lib/social/image"

// Ticket 43 (FR-041): the PNG of a social template, for editors and admins only. The Proxy answers 404 or 403 first
// (the matcher covers /admin); this route checks the staff decision itself too, and answers 503 when it cannot be
// checked (D-046). Never cached: the counts are live.
export async function GET(request: Request) {
  const { access } = await staffSession()
  if (access.status === "unavailable") return new Response(null, { status: 503 })
  if (access.status !== "allowed") return new Response(null, { status: 404 })
  const params = new URL(request.url).searchParams
  const read = readSocialQuery(Object.fromEntries(params))
  if ("error" in read) return new Response(read.error, { status: 400 })
  const image = await socialImage(read.query, {
    "cache-control": "private, no-store",
    ...(params.get("download") === "1" && {
      "content-disposition": `attachment; filename="${socialFileName(read.query)}"`,
    }),
  })
  return image === "empty" || image === "media" ? new Response(image, { status: 404 }) : image
}
