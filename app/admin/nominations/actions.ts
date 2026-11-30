"use server"

import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { keepCountry } from "@/lib/country-filter"
import { appDb } from "@/lib/db/pool"
import { decideSubmission } from "@/lib/listings"
import { nominationNotAddedMail } from "@/lib/mail/templates"
import { mailTransport } from "@/lib/mail/transport"

// Ticket 32 (FR-034, FR-035, FR-023, D-043): an editor's decision on a nomination. As for listings (ticket 25), the
// action reads the staff decision itself, validates the form, and lets the database check the role and this live,
// stepped-up session again and decide only a nomination still pending. An approval opens the new draft listing; a
// rejection emails its reason, never the internal note, to a submitter who asked to hear back.

const decision = z.object({
  submission: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().min(3).max(500),
  note: z.string().trim().max(2000).default(""),
})

export async function decideNomination(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin") // Proxy answers 404 or 403 there
  const submission = z.uuid().safeParse(form.get("submission")).data
  if (!submission) redirect("/admin/nominations")
  const parsed = decision.safeParse(Object.fromEntries(form))
  // Back to the nomination, keeping the queue's filter (geo-expansion ticket 08).
  const back = (query: string) =>
    keepCountry(`/admin/nominations/${submission}?${query}`, form.get("country"))
  if (!parsed.success) redirect(back("error=invalid"))
  const d = parsed.data
  const actor = { userId: user.id, sessionToken }
  const result = await decideSubmission(appDb(), actor, submission, d.decision, d.reason, d.note)
  if (result.outcome !== "done") redirect(back(`error=${result.outcome}`))
  if (result.shop) redirect(`/admin/listings/${result.shop}?done=approved`)
  const sent = result.notify
    ? (await mailTransport().send(nominationNotAddedMail(result.notify, d.reason))).ok
    : null
  const done = sent === null ? "rejectedQuiet" : sent ? "rejectedSent" : "rejectedFailed"
  redirect(back(`done=${done}`))
}
