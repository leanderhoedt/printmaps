"use server"

import { updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { keepCountry } from "@/lib/country-filter"
import { appDb } from "@/lib/db/pool"
import { publicTags } from "@/lib/listings"
import { removalDecisionMail } from "@/lib/mail/templates"
import { mailTransport } from "@/lib/mail/transport"
import { messages } from "@/lib/messages"
import { decideReport, hideForRemoval, removalNotice, staffReports } from "@/lib/reports"

// Ticket 38 (FR-021, FR-035, D-043): an editor's decision on a correction or problem report. As for nominations and
// claims, the action reads the staff decision itself, validates the form, and lets the database check the role and this
// live, stepped-up session again and decide only a report still pending. An applied correction changes the public
// profile, so its cache tags expire at once. A removal or privacy request's requester is emailed the decision (47); for
// other reports nothing is mailed, the visitor's receipt went out when they sent it.

const decision = z.object({
  report: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().min(3).max(500),
  note: z.string().trim().max(2000).default(""),
  // Ticket 92: a redacted description, and the personal data it removes (one per line).
  replacement: z.string().trim().max(1000).default(""),
  erase: z.string().trim().max(2100).default(""), // up to 10 lines of 200 characters (erase_detail)
  coarsen: z.literal("on").optional(), // other personal data: the town only (a home address)
})

/** Back to the report, keeping the queue's filter (geo-expansion ticket 08). */
const back = (form: FormData, report: string, query: string) =>
  keepCountry(`/admin/reports/${report}?${query}`, form.get("country"))

export async function decideReportAction(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin") // Proxy answers 404 or 403 there
  const report = z.uuid().safeParse(form.get("report")).data
  if (!report) redirect("/admin/reports")
  const parsed = decision.safeParse(Object.fromEntries(form))
  if (!parsed.success) redirect(back(form, report, "error=invalid"))
  const d = parsed.data
  const actor = { userId: user.id, sessionToken }
  const result = await decideReport(
    appDb(),
    actor,
    report,
    d.decision,
    d.reason,
    d.note,
    d.replacement,
    d.erase,
    d.coarsen === "on",
  )
  if (result.outcome !== "done") redirect(back(form, report, `error=${result.outcome}`))
  if (result.changed) for (const tag of publicTags(result.shop!)) updateTag(tag)
  // Ticket 47 (FR-052.3–5): the decision itself hid or restored a removal request's listing (decide_report); here the
  // requester gets the decision and its reason, never an internal note.
  const notice = await removalNotice(appDb(), actor, report)
  if (notice) {
    const sent = await sendRemovalNotice(notice)
    const done =
      notice.status !== "approved"
        ? "removalRejected"
        : notice.detail === "other"
          ? "removalOtherApproved" // D-059: named values and/or town only; the reason says what changed
          : notice.detail
            ? "removalDetailApproved" // ticket 92: one detail, the listing stays
            : "removalApproved"
    redirect(back(form, report, `done=${done}${sent ? "" : "Quiet"}`))
  }
  const done = result.changed ? "applied" : d.decision
  redirect(back(form, report, `done=${done}`))
}

const sendRemovalNotice = async (notice: NonNullable<Awaited<ReturnType<typeof removalNotice>>>) =>
  (
    await mailTransport().send(
      removalDecisionMail(
        notice.email,
        notice.shopName,
        notice.status === "approved",
        notice.reason,
        notice.detail,
      ),
    )
  ).ok

const staffActor = async () => {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  return { userId: user.id, sessionToken }
}

/**
 * Ticket 47 (FR-052.3): one action hides a removal or privacy request's listing while an editor decides. The database
 * suppresses it through the publishing service and records that this request did, in one transaction; a listing
 * already hidden for another reason is left as it is.
 */
export async function hideListingAction(form: FormData) {
  const actor = await staffActor()
  const report = z.uuid().safeParse(form.get("report")).data
  if (!report) redirect("/admin/reports")
  const outcome = await hideForRemoval(appDb(), actor, report, messages.admin.reports.hideReason)
  if (outcome !== "done") redirect(back(form, report, `error=${outcome}`))
  const listing = (await staffReports(appDb(), actor))?.find((r) => r.id === report)?.shopId
  if (listing) for (const tag of publicTags(listing)) updateTag(tag)
  redirect(back(form, report, "done=hidden"))
}

/** Ticket 47 (FR-052.4): sends a decided request's notice again, for a mail that could not be sent. */
export async function resendNoticeAction(form: FormData) {
  const actor = await staffActor()
  const report = z.uuid().safeParse(form.get("report")).data
  if (!report) redirect("/admin/reports")
  const notice = await removalNotice(appDb(), actor, report)
  // Ticket 61 (FR-051): the address goes 30 days after the last notice, and with it the resend.
  if (!notice) redirect(back(form, report, "error=address_gone"))
  const sent = (await sendRemovalNotice(notice)) ? "noticeSent" : "noticeFailed"
  redirect(back(form, report, `done=${sent}`))
}
