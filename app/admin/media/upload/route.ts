import { staffSession } from "@/lib/auth/staff"
import { receiveUpload } from "@/lib/media/upload"

// Ticket 50: an editor's upload to any listing (the form's `listing`), from its admin page. Proxy answers 404 or 403
// first; this and the database check the stepped-up staff session again.
export async function POST(request: Request) {
  const { access, user, sessionToken } = await staffSession()
  const staff =
    access.status === "allowed" && user && sessionToken ? { userId: user.id, sessionToken } : null
  const referer = new URL(request.headers.get("referer") ?? "/admin", "http://local").pathname
  return receiveUpload(
    request,
    staff,
    null,
    referer.startsWith("/admin/listings/") ? referer : "/admin/media",
  )
}
