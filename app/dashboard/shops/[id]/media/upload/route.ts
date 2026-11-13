import { accountSession } from "@/lib/auth/server"
import { receiveUpload } from "@/lib/media/upload"

// Ticket 50: an owner's upload (lib/media/upload). The Proxy answers 403 for an account that does not manage the
// listing; the database checks the session and the membership again.
export async function POST(
  request: Request,
  { params }: RouteContext<"/dashboard/shops/[id]/media/upload">,
) {
  const id = (await params).id
  const session = await accountSession()
  return receiveUpload(
    request,
    session && { userId: session.id, sessionToken: session.sessionToken },
    id,
    `/dashboard/shops/${id}/media`,
  )
}
