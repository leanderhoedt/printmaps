"use server"

import { updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { recordEvent } from "@/lib/activity"
import { staffSession } from "@/lib/auth/staff"
import { decideClaim } from "@/lib/claims"
import { keepCountry } from "@/lib/country-filter"
import { appDb } from "@/lib/db/pool"
import { publicTags } from "@/lib/listings"
import { claimApprovedMail, claimNotApprovedMail, ownershipEndedMail } from "@/lib/mail/templates"
import { mailTransport } from "@/lib/mail/transport"
import { siteUrl } from "@/lib/site-url"

// Ticket 39 (FR-025, FR-029, FR-024, D-043): an editor's decision on a claim. As for listings and nominations, the
// action reads the staff decision itself, validates the form, and lets the database check the role and this live,
// stepped-up session again and decide only a claim still pending. An approval changes the public profile ("Owner
// claimed"), so its cache tags expire at once. The claimant consented to the decision mail when claiming; a rejection's
// mail carries the reason, never the internal note. An owner an override replaced is told, without the reason.

const decision = z.object({
  claim: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().min(3).max(500),
  note: z.string().trim().max(2000).default(""),
  override: z.string().trim().max(500).default(""),
})

export async function decideClaimAction(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin") // Proxy answers 404 or 403 there
  const claim = z.uuid().safeParse(form.get("claim")).data
  if (!claim) redirect("/admin/claims")
  const parsed = decision.safeParse(Object.fromEntries(form))
  // Back to the claim, keeping the queue's filter (geo-expansion ticket 08).
  const back = (query: string) =>
    keepCountry(`/admin/claims/${claim}?${query}`, form.get("country"))
  if (!parsed.success) redirect(back("error=invalid"))
  const d = parsed.data
  const result = await decideClaim(
    appDb(),
    { userId: user.id, sessionToken },
    claim,
    d.decision,
    d.reason,
    d.note,
    d.override,
  )
  if (result.outcome !== "done") redirect(back(`error=${result.outcome}`))
  if (d.decision === "approved") {
    for (const tag of publicTags(result.shop!)) updateTag(tag)
    await recordEvent(appDb(), "listing_claim_approved", "") // ticket 48 (44): a count, nothing of the claim
  }
  const link = new URL(`/dashboard/claims/${claim}`, siteUrl()).href
  const profile = new URL(`/shops/${result.shopSlug}`, siteUrl()).href
  const transport = mailTransport()
  // Not approved: the way to try again is a new claim from the profile (COPY review A2: no reply address is kept).
  const mail =
    d.decision === "approved"
      ? claimApprovedMail(result.notify!, result.shopName!, link)
      : claimNotApprovedMail(result.notify!, result.shopName!, d.reason, profile)
  const sent = (
    await Promise.all([
      transport.send(mail),
      ...result.ended.map((owner) =>
        transport.send(ownershipEndedMail(owner, result.shopName!, profile)),
      ),
    ])
  ).every((r) => r.ok)
  redirect(back(`done=${d.decision}${sent ? "Sent" : "Failed"}`))
}
