import { accountSession } from "@/lib/auth/server"
import { appDb } from "@/lib/db/pool"
import { mediaFile, privateFileResponse } from "@/lib/media/assets"

// Ticket 50: an owner's own uploaded file, as stored (metadata stripped), for the dashboard's list. The Proxy answers
// 403 for an account that does not manage the listing; the database checks the session and the membership again.
export async function GET(
  _: Request,
  { params }: RouteContext<"/dashboard/shops/[id]/media/[media]">,
) {
  const session = await accountSession()
  if (!session) return privateFileResponse(null)
  const file = await mediaFile(
    appDb(),
    { userId: session.id, sessionToken: session.sessionToken },
    (await params).media,
  )
  return privateFileResponse(file)
}
