import { z } from "zod"

import { accountSession } from "@/lib/auth/server"
import { addClaimDocument } from "@/lib/claim-documents"
import { appDb } from "@/lib/db/pool"
import { MAX_MEDIA_BYTES } from "@/lib/media/process"
import { siteUrl } from "@/lib/site-url"
import { report } from "@/lib/monitoring"

// Ticket 53 (FR-025; migration 0043): a claimant adds a private document to their own pending claim. A same-origin
// native form post of known length (a little over the 4 MB file limit for the form's own bytes), from a signed-in caller;
// the database checks the session, the claim's owner and its state again. The answer returns to the claim's page with
// the outcome (no file name or content is echoed).
const MAX_REQUEST = MAX_MEDIA_BYTES + 64 * 1024

export async function POST(
  request: Request,
  { params }: RouteContext<"/dashboard/claims/[id]/documents">,
) {
  const claim = z.uuid().safeParse((await params).id).data
  const back = (outcome: string) =>
    Response.redirect(
      new URL(`/dashboard/claims/${claim ?? ""}?upload=${outcome}#documents`, siteUrl()),
      303,
    )
  if (request.headers.get("origin") !== siteUrl().origin)
    return new Response(null, { status: 403, headers: { "cache-control": "no-store" } })
  if (!claim) return new Response(null, { status: 404, headers: { "cache-control": "no-store" } })
  const length = Number(request.headers.get("content-length"))
  if (!length) return back("failed")
  if (length > MAX_REQUEST) return back("too_large")
  const session = await accountSession()
  if (!session) return back("refused")
  const form = await request.formData().catch(() => null)
  const file = form?.get("document")
  if (!(file instanceof File) || file.size === 0) return back("failed")
  try {
    const outcome = await addClaimDocument(
      appDb(),
      { userId: session.id, sessionToken: session.sessionToken },
      claim,
      { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name },
    )
    if (!outcome) return back("refused")
    if (outcome.status === "problem") return back(outcome.problem)
    return back(outcome.status === "invalid" ? "failed" : outcome.status)
  } catch (error) {
    // The kind and code only: a database message can echo a value.
    const { name, code } = error as { name?: string; code?: string }
    report({
      event: "claim_document_upload_failed",
      name: name ?? "error",
      code: code ?? "no code",
    })
    return back("failed")
  }
}
