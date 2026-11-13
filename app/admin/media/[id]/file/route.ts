import { staffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { mediaFile, privateFileResponse } from "@/lib/media/assets"

// Ticket 50: a waiting file, as stored, for the media queue. Proxy answers 404 or 403 first; this and the database
// check the stepped-up staff session again.
export async function GET(_: Request, { params }: RouteContext<"/admin/media/[id]/file">) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) return privateFileResponse(null)
  return privateFileResponse(
    await mediaFile(appDb(), { userId: user.id, sessionToken }, (await params).id),
  )
}
