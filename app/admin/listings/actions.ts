"use server"

import { updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { endOwnership } from "@/lib/claims"
import { appDb } from "@/lib/db/pool"
import { ENUMS } from "@/lib/db/types"
import {
  CHANGEABLE,
  changeStatus,
  liveNotices,
  publicTags,
  setPrecision,
  STATUS_CHANGE,
} from "@/lib/listings"
import { ownershipRevokedMail, profileLiveMail } from "@/lib/mail/templates"
import { mailTransport } from "@/lib/mail/transport"
import { siteUrl } from "@/lib/site-url"

// Ticket 25 (FR-035, FR-048, D-043): one Server Action for every listing change. It reads the staff decision itself
// (Proxy and the page are not trusted here), validates the form, and lets the database check the role and this live,
// stepped-up session again and apply the change only from the state the editor saw. A done change expires the
// listing's public cache tags at once (updateTag: the next request waits for fresh data). The answer is the listing's
// page with what happened; a Server Action has no HTTP status. A publish also tells the submitters of the nomination it
// came from, who asked to hear back, that the profile is live (ticket 32), once.

const reason = z.string().trim().min(3).max(500)
const change = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("status"),
    shop: z.uuid(),
    seen: z.enum(CHANGEABLE),
    reason,
  }),
  z.object({
    kind: z.literal("precision"),
    shop: z.uuid(),
    seen: z.enum(ENUMS.location_precision),
    target: z.enum(ENUMS.location_precision),
    reason,
  }),
])

export async function changeListing(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin") // Proxy answers 404 or 403 there
  const parsed = change.safeParse(Object.fromEntries(form))
  const shop = z.uuid().safeParse(form.get("shop")).data
  if (!parsed.success) redirect(shop ? `/admin/listings/${shop}?error=invalid` : "/admin/listings")
  const p = parsed.data
  const actor = { userId: user.id, sessionToken }
  const result =
    p.kind === "status"
      ? await changeStatus(appDb(), actor, p.shop, p.seen, p.reason)
      : await setPrecision(appDb(), actor, p.shop, p.seen, p.target, p.reason)
  if (result === "done") for (const tag of publicTags(p.shop)) updateTag(tag)
  const done = p.kind === "status" ? STATUS_CHANGE[p.seen] : "precision"
  let notice = ""
  if (result === "done" && done === "publish") {
    const notices = await liveNotices(appDb(), actor, p.shop)
    const sent = await Promise.all(
      notices.map(async (n) => {
        const link = new URL(`/shops/${n.slug}`, siteUrl()).href
        return (await mailTransport().send(profileLiveMail(n.email, n.name, link))).ok
      }),
    )
    if (sent.length) notice = `&notice=${sent.every(Boolean) ? "sent" : "failed"}`
  }
  redirect(
    `/admin/listings/${p.shop}?${result === "done" ? `done=${done}${notice}` : `error=${result}`}`,
  )
}

/**
 * Ticket 49 (FR-028, FR-025): an editor ends an ownership in a dispute, with a reason. The database checks the role
 * and the stepped-up session again; the former owner is emailed the reason (never an internal note: there is none),
 * and the profile's cache expires, since "Owner claimed" may go.
 */
export async function endOwnershipAction(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const parsed = z
    .object({ shop: z.uuid(), owner: z.uuid(), reason })
    .safeParse(Object.fromEntries(form))
  const shop = z.uuid().safeParse(form.get("shop")).data
  if (!parsed.success) redirect(shop ? `/admin/listings/${shop}?error=invalid` : "/admin/listings")
  const { owner, reason: why } = parsed.data
  const result = await endOwnership(
    appDb(),
    { userId: user.id, sessionToken },
    parsed.data.shop,
    owner,
    why,
  )
  if (result.outcome === "conflict") redirect(`/admin/listings/${parsed.data.shop}?error=ownership`)
  if (result.outcome !== "done")
    redirect(`/admin/listings/${parsed.data.shop}?error=${result.outcome}`)
  for (const tag of publicTags(parsed.data.shop)) updateTag(tag)
  const link = new URL(`/shops/${result.shopSlug}`, siteUrl()).href
  const sent = (
    await mailTransport().send(ownershipRevokedMail(result.email!, result.shopName!, why, link))
  ).ok
  redirect(
    `/admin/listings/${parsed.data.shop}?done=${sent ? "ownershipEnded" : "ownershipEndedQuiet"}`,
  )
}
