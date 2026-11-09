"use server"

import { updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { publicTags } from "@/lib/listings"
import { changeStatus } from "@/lib/listings"
import { removalDecisionMail } from "@/lib/mail/templates"
import { mailTransport } from "@/lib/mail/transport"
import { messages } from "@/lib/messages"
import { decideReport, markSuppressed, removalNotice } from "@/lib/reports"

// Ticket 38 (FR-021, FR-035, D-043): an editor's decision on a correction or problem report. As for nominations and
// claims, the action reads the staff decision itself, validates the form, and lets the database check the role and this
// live, stepped-up session again and decide only a report still pending. An applied correction changes the public
// profile, so its cache tags expire at once. Nothing is mailed: the visitor's receipt went out when they sent it.

const decision = z.object({
  report: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().min(3).max(500),
  note: z.string().trim().max(2000).default(""),
})

export async function decideReportAction(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin") // Proxy answers 404 or 403 there
  const report = z.uuid().safeParse(form.get("report")).data
  if (!report) redirect("/admin/reports")
  const parsed = decision.safeParse(Object.fromEntries(form))
  if (!parsed.success) redirect(`/admin/reports/${report}?error=invalid`)
  const d = parsed.data
  const actor = { userId: user.id, sessionToken }
  const result = await decideReport(appDb(), actor, report, d.decision, d.reason, d.note)
  if (result.outcome !== "done") redirect(`/admin/reports/${report}?error=${result.outcome}`)
  if (result.changed) for (const tag of publicTags(result.shop!)) updateTag(tag)
  // Ticket 47 (FR-052.3–5): a removal or privacy request's listing stays hidden when approved (hidden now if it was not)
  // and is restored when rejected after being hidden; the requester gets the decision and its reason, never a note.
  const notice = await removalNotice(appDb(), actor, report)
  if (notice) {
    const approved = notice.status === "approved"
    if (approved !== notice.suppressed) {
      const outcome = await changeStatus(
        appDb(),
        actor,
        result.shop!,
        approved ? "published" : "suppressed",
        d.reason,
      )
      if (outcome === "done") for (const tag of publicTags(result.shop!)) updateTag(tag)
    }
    const sent = (
      await mailTransport().send(
        removalDecisionMail(notice.email, notice.shopName, approved, d.reason),
      )
    ).ok
    const done = approved ? "removalApproved" : "removalRejected"
    redirect(`/admin/reports/${report}?done=${done}${sent ? "" : "Quiet"}`)
  }
  const done = result.changed ? "applied" : d.decision
  redirect(`/admin/reports/${report}?done=${done}`)
}

/**
 * Ticket 47 (FR-052.3): one action hides a removal or privacy request's listing while an editor decides, through the
 * publishing service (a suppression with its reason and audit event), and records it on the request.
 */
export async function hideListingAction(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const parsed = z.object({ report: z.uuid(), shop: z.uuid() }).safeParse(Object.fromEntries(form))
  if (!parsed.success) redirect("/admin/reports")
  const { report, shop } = parsed.data
  const actor = { userId: user.id, sessionToken }
  const outcome = await changeStatus(
    appDb(),
    actor,
    shop,
    "published",
    messages.admin.reports.hideReason,
  )
  // "conflict": it was not public any more (suppressed already, or archived); it is hidden all the same.
  if (outcome !== "done" && outcome !== "conflict")
    redirect(`/admin/reports/${report}?error=${outcome}`)
  if (outcome === "done") for (const tag of publicTags(shop)) updateTag(tag)
  if (!(await markSuppressed(appDb(), actor, report)))
    redirect(`/admin/reports/${report}?error=invalid`)
  redirect(`/admin/reports/${report}?done=hidden`)
}
