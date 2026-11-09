"use server"

import { updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { publicTags } from "@/lib/listings"
import { decideReport } from "@/lib/reports"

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
  const result = await decideReport(
    appDb(),
    { userId: user.id, sessionToken },
    report,
    d.decision,
    d.reason,
    d.note,
  )
  if (result.outcome !== "done") redirect(`/admin/reports/${report}?error=${result.outcome}`)
  if (result.changed) for (const tag of publicTags(result.shop!)) updateTag(tag)
  const done = result.changed ? "applied" : d.decision
  redirect(`/admin/reports/${report}?done=${done}`)
}
