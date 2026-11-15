"use server"

import { updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import {
  checkCapability,
  decideCapabilityProposal,
  withdrawCapabilityCheck,
} from "@/lib/capability-updates"
import { changeOwnership } from "@/lib/claims"
import { appDb } from "@/lib/db/pool"
import { ENUMS } from "@/lib/db/types"
import {
  archiveListing,
  CHANGEABLE,
  clearPrivacyMatch,
  changeStatus,
  liveNotices,
  MERGEABLE,
  mergeListing,
  publicTags,
  renameListing,
  setPrecision,
  STATUS_CHANGE,
  reviewRepublication,
} from "@/lib/listings"
import {
  ownershipEndedByEditorMail,
  ownershipGrantedMail,
  profileLiveMail,
} from "@/lib/mail/templates"
import { mailTransport } from "@/lib/mail/transport"
import { takeDownMedia } from "@/lib/media/assets"
import { SLUG } from "@/lib/shops/listing-status"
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

/*
 * Ticket 31 (FR-019, FR-035): close (archive), merge into another listing, rename. The same checks as above; a merge
 * expires both listings' tags. The canonical listing is named by its slug, or its profile's address pasted whole.
 */
const curation = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("archive"), shop: z.uuid(), reason }),
  z.object({
    kind: z.literal("merge"),
    shop: z.uuid(),
    seen: z.enum(MERGEABLE),
    canonical: z
      .string()
      .trim()
      .max(300)
      .transform((v) =>
        v
          .replace(/^.*\/shops\//, "")
          .replace(/[/?#].*$/, "")
          .toLowerCase(),
      )
      .pipe(z.string().regex(SLUG).max(120)),
    reason,
  }),
  z.object({
    kind: z.literal("rename"),
    shop: z.uuid(),
    seen: z.string().regex(SLUG),
    name: z.string().trim().min(2).max(120),
    reason,
  }),
])

export async function curateListing(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const parsed = curation.safeParse(Object.fromEntries(form))
  const shop = z.uuid().safeParse(form.get("shop")).data
  if (!parsed.success) redirect(shop ? `/admin/listings/${shop}?error=invalid` : "/admin/listings")
  const p = parsed.data
  const actor = { userId: user.id, sessionToken }
  const result =
    p.kind === "archive"
      ? { outcome: await archiveListing(appDb(), actor, p.shop, p.reason) }
      : p.kind === "merge"
        ? await mergeListing(appDb(), actor, p.shop, p.seen, p.canonical, p.reason)
        : await renameListing(appDb(), actor, p.shop, p.seen, p.name, p.reason)
  if (result.outcome === "done") {
    for (const tag of publicTags(p.shop)) updateTag(tag)
    if ("canonical" in result && result.canonical)
      for (const tag of publicTags(result.canonical)) updateTag(tag)
  }
  const done = { archive: "archived", merge: "merged", rename: "renamed" }[p.kind]
  // A merge or rename the database refuses names what to check: the listing to keep, or the name.
  const error =
    result.outcome === "invalid" && p.kind !== "archive"
      ? `${p.kind}Invalid`
      : result.outcome === "target_removed"
        ? "mergePrivacy"
        : result.outcome === "target_reports"
          ? "mergeReports"
          : result.outcome
  redirect(
    `/admin/listings/${p.shop}?${result.outcome === "done" ? `done=${done}` : `error=${error}`}`,
  )
}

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
 * Ticket 49 (FR-028, FR-025): an editor ends an ownership in a dispute, or transfers it to another account, with a
 * reason. The database checks the role and the stepped-up session again; the former owner is emailed the reason (never
 * an internal note: there is none), a new owner is told, and the profile's cache expires, since "Owner claimed" may
 * change.
 */
export async function changeOwnershipAction(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const parsed = z
    .object({
      shop: z.uuid(),
      owner: z.uuid(),
      reason,
      successor: z.union([z.literal(""), z.email().max(254)]).default(""),
    })
    .safeParse(Object.fromEntries(form))
  if (!parsed.success) {
    const shop = z.uuid().safeParse(form.get("shop")).data
    redirect(shop ? `/admin/listings/${shop}?error=invalid` : "/admin/listings")
  }
  const { shop, owner, reason: why, successor } = parsed.data
  const result = await changeOwnership(
    appDb(),
    { userId: user.id, sessionToken },
    shop,
    owner,
    why,
    successor || null,
  )
  if (result.outcome !== "done") {
    const error = result.outcome === "conflict" ? "ownership" : result.outcome
    redirect(`/admin/listings/${shop}?error=${error}`)
  }
  for (const tag of publicTags(shop)) updateTag(tag)
  const transport = mailTransport()
  const sent = await Promise.all([
    transport.send(
      ownershipEndedByEditorMail(
        result.email,
        result.shopName,
        why,
        new URL(`/shops/${result.shopSlug}`, siteUrl()).href,
      ),
    ),
    ...(result.successorEmail
      ? [
          transport.send(
            ownershipGrantedMail(
              result.successorEmail,
              result.shopName,
              new URL("/dashboard", siteUrl()).href,
            ),
          ),
        ]
      : []),
  ])
  const done = result.successorEmail ? "ownershipTransferred" : "ownershipEnded"
  redirect(`/admin/listings/${shop}?done=${done}${sent.every((s) => s.ok) ? "" : "Quiet"}`)
}

/*
 * Ticket 51 (FR-026, FR-029, FR-015; D-016): an editor checks a capability against documented evidence, withdraws a
 * check, or decides an owner's capability update. The same checks as above; a done change expires the listing's tags.
 */
const capability = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("check"),
    shop: z.uuid(),
    term: z.string().regex(/^[a-z0-9_]{1,64}$/),
    seen: z.enum(ENUMS.provision),
    evidence: z.string().trim().min(1).max(2048),
    note: z.string().trim().max(500).default(""),
  }),
  z.object({
    kind: z.literal("withdraw"),
    shop: z.uuid(),
    term: z.string().regex(/^[a-z0-9_]{1,64}$/),
    reason,
  }),
  z.object({
    kind: z.literal("decide"),
    shop: z.uuid(),
    proposal: z.uuid(),
    decision: z.enum(["approved", "rejected"]),
    reason,
  }),
])

export async function capabilityAction(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const parsed = capability.safeParse(Object.fromEntries(form))
  const shop = z.uuid().safeParse(form.get("shop")).data
  if (!parsed.success) redirect(shop ? `/admin/listings/${shop}?error=invalid` : "/admin/listings")
  const p = parsed.data
  const actor = { userId: user.id, sessionToken }
  const { outcome, shop: changed = p.shop } =
    p.kind === "check"
      ? {
          outcome: await checkCapability(
            appDb(),
            actor,
            p.shop,
            p.term,
            p.seen,
            p.evidence,
            p.note,
          ),
        }
      : p.kind === "withdraw"
        ? { outcome: await withdrawCapabilityCheck(appDb(), actor, p.shop, p.term, p.reason) }
        : await decideCapabilityProposal(appDb(), actor, p.proposal, p.decision, p.reason)
  // The listing the database changed: a proposal's own, whatever the form said.
  if (outcome === "done") for (const tag of publicTags(changed)) updateTag(tag)
  const done = {
    check: "checked",
    withdraw: "withdrawn",
    decide:
      p.kind === "decide" && p.decision === "rejected"
        ? "capabilitiesRejected"
        : "capabilitiesApproved",
  }[p.kind]
  // A check the database refuses as invalid names what to fix: the evidence link or the note.
  const error = p.kind === "check" && outcome === "invalid" ? "evidence" : outcome
  redirect(`/admin/listings/${changed}?${outcome === "done" ? `done=${done}` : `error=${error}`}`)
}

/**
 * D-068 (owner, 2026-11-13): an admin's documented review that republishing a listing removed at someone's request is
 * permissible. It publishes nothing; the database checks the admin role and the stepped-up session, and records the
 * review with its reason (staff only).
 */
export async function reviewRepublicationAction(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const shop = z.uuid().safeParse(form.get("shop")).data
  if (!shop) redirect("/admin/listings")
  const why = z.string().trim().min(20).max(1000).safeParse(form.get("reason"))
  if (!why.success) redirect(`/admin/listings/${shop}?error=reviewInvalid`)
  const result = await reviewRepublication(
    appDb(),
    { userId: user.id, sessionToken },
    shop,
    why.data,
  )
  if (result === "refused") redirect(`/admin/listings/${shop}?error=refused`)
  if (result === "invalid") redirect(`/admin/listings/${shop}?error=reviewInvalid`)
  if (result === "names_detail") redirect(`/admin/listings/${shop}?error=reviewNamesDetail`)
  redirect(`/admin/listings/${shop}?${result === "done" ? "done=reviewed" : "error=reviewNone"}`)
}

/**
 * Ticket 54 (FR-016; docs/03 "Expired media rights", docs/05 takedown): an editor takes an approved image down. It is
 * deleted with its files (media_take_down checks the stepped-up session again and audits a takedown), and the listing's
 * public pages are refreshed at once; the media route asks the database on every request, so delivery stops too.
 */
export async function takeDownMediaAction(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const shop = z.uuid().safeParse(form.get("shop")).data
  if (!shop) redirect("/admin/listings")
  const done = await takeDownMedia(
    appDb(),
    { userId: user.id, sessionToken },
    String(form.get("media") ?? ""),
  )
  if (!done) redirect("/admin/mfa")
  if (done === "gone") redirect(`/admin/listings/${shop}?error=mediaGone`)
  for (const tag of publicTags(done.shop)) updateTag(tag)
  redirect(`/admin/listings/${shop}?done=mediaTakenDown`)
}

/**
 * D-068 safeguards (migration 0042): an admin records the documented review that a listing is not the business removed
 * for privacy reasons that it matches. The database checks the admin role and the stepped-up session again.
 */
export async function clearPrivacyMatchAction(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const shop = z.uuid().safeParse(form.get("shop")).data
  const removed = z.uuid().safeParse(form.get("removed")).data
  if (!shop) redirect("/admin/listings")
  if (!removed) redirect(`/admin/listings/${shop}?error=clear_no_match`)
  const done = await clearPrivacyMatch(
    appDb(),
    { userId: user.id, sessionToken },
    shop,
    removed,
    String(form.get("reason") ?? ""),
  )
  if (done === "refused") redirect("/admin/mfa")
  redirect(
    `/admin/listings/${shop}?${done === "done" ? "done=privacyCleared" : `error=clear_${done}`}`,
  )
}
