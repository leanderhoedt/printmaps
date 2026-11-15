import { staffSession } from "@/lib/auth/staff"
import { claimDocumentFile, documentResponse, linkValid } from "@/lib/claim-documents"
import { appDb } from "@/lib/db/pool"

// Ticket 53 (FR-025; docs/05 private evidence): one claim document for one editor, through the signed link the claim's
// page made for them (five minutes, for this claim's document and this editor). Proxy answers 404 or 403 first for anyone
// who is not staff; this checks the link and the stepped-up session, and the database checks the session, the claim and
// that the document was made safe (ticket 98), and audits the opening. Never cached, never sniffed, sandboxed; a PDF
// downloads. Any refusal is the same 404.
export async function GET(
  request: Request,
  { params }: RouteContext<"/admin/claims/[id]/documents/[doc]">,
) {
  const { id, doc } = await params
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) return documentResponse(null)
  const url = new URL(request.url)
  if (
    !linkValid(id, doc, user.id, url.searchParams.get("expires"), url.searchParams.get("signature"))
  )
    return documentResponse(null)
  return documentResponse(
    await claimDocumentFile(appDb(), { userId: user.id, sessionToken }, id, doc),
  )
}
