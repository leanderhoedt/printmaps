import "server-only"

import type { Db } from "@/lib/db/pool"
import type { Enum } from "@/lib/db/types"
import type { Warning } from "@/lib/imports/fields"
import { SHOPS_LIST_TAG, shopTag, SITEMAP_TAG } from "@/lib/shops/cache-tags"

// Ticket 25 (FR-019, FR-034, FR-035, FR-048; TEST-SEAMS S2): publish, suppress and restore a listing, and change its
// location precision, through the database functions of migration 0009. They run as listing_publisher, check the
// actor's role and live, stepped-up session again, apply only if the listing is still in the state the editor saw, and
// write the audit event in the same transaction. The caller (a Server Action) checks the full staff decision first and
// then expires `publicTags` (ADR-0007 §3, FR-048).

export type ListingStatus = Enum<"listing_status">
export type Precision = Enum<"location_precision">
/** The staff member acting, and their Better Auth session's token, which the database checks (never sent anywhere). */
export type Actor = { userId: string; sessionToken: string }
/**
 * done; conflict: someone changed it first; invalid: no such change, or a reason out of bounds; refused: not staff;
 * privacy_removed: an approved privacy removal locks it until an admin's review (D-068); removal_open: a removal or
 * privacy request about it waits for its decision; privacy_match: it may re-create a business removed for privacy
 * reasons, so an admin must review it first (D-068 safeguards, migration 0042); privacy_erased: it holds a value erased
 * from such a removed listing; publication: the listing's country does not authorize it to be published (closed;
 * test, which publishes only labelled synthetic listings; public, which publishes only genuine ones: ADR-0012 §2,
 * migration 0049).
 */
export type Outcome = "conflict" | "invalid" | "refused" | (typeof PASSED)[number]
/** The answers the database gives by name; conflict, invalid and refused come from its errors and empty answers. */
const PASSED = [
  "done",
  "privacy_removed",
  "removal_open",
  "privacy_match",
  "privacy_erased",
  "publication",
] as const
const passed = (answer: string): answer is (typeof PASSED)[number] =>
  (PASSED as readonly string[]).includes(answer)

/**
 * The one status change each status allows (the database holds the same table and decides): a draft or pending
 * listing is published, a published one suppressed, a suppressed one restored, and an archived one suppressed (a
 * privacy request about a closed shop: the 404, never the 410, FR-019). Archiving, merging and renaming are below.
 */
export const STATUS_CHANGE = {
  draft: "publish",
  pending: "publish",
  published: "suppress",
  suppressed: "restore",
  archived: "suppress",
} as const satisfies Partial<Record<ListingStatus, string>>
export type ChangeableStatus = keyof typeof STATUS_CHANGE
export const CHANGEABLE = Object.keys(STATUS_CHANGE) as [ChangeableStatus, ...ChangeableStatus[]]
export const isChangeable = (status: ListingStatus): status is ChangeableStatus =>
  Object.hasOwn(STATUS_CHANGE, status)
const TARGET = { publish: "published", suppress: "suppressed", restore: "published" } as const

export type StaffListing = {
  id: string
  slug: string
  name: string
  place: string
  status: ListingStatus
  precision: Precision
  hasPoint: boolean
  reason: string | null
  changedAt: string | null
  /** When it was closed or merged (ticket 31): it is never published again. */
  archivedAt: string | null
}

/** A database refusal as an outcome: not staff, or no such change; anything else is a failure. */
export function refusal(error: unknown): "refused" | "invalid" {
  const code = (error as { code?: string }).code
  if (code === "42501") return "refused"
  if (code === "22023") return "invalid"
  throw error
}

async function outcome(run: Promise<{ rows: { outcome: string }[] }>): Promise<Outcome> {
  try {
    const answer = (await run).rows[0]!.outcome
    return passed(answer) ? answer : "conflict"
  } catch (error) {
    return refusal(error)
  }
}

/** Moves a listing from the status the editor saw on, as STATUS_CHANGE says, with a reason. */
export const changeStatus = (
  db: Db,
  actor: Actor,
  shop: string,
  seen: ChangeableStatus,
  reason: string,
) =>
  outcome(
    db.query<{ outcome: string }>(
      "select public.change_listing_status($1, $2, $3, $4, $5, $6) as outcome",
      [actor.userId, actor.sessionToken, shop, seen, TARGET[STATUS_CHANGE[seen]], reason],
    ),
  )

/**
 * What an editor reviews about a listing's place before deciding (geo-expansion 01, ADR-0012 §4, §6; migration 0049
 * `listing_warnings`): a postal code the gazetteer does not confirm, a point just outside its country within the border
 * tolerance. `proposed`: a postal code under review (a correction) instead of the stored one. Null when not staff.
 */
export type PlaceWarning = Warning["code"]
export async function listingWarnings(
  db: Db,
  actor: Actor,
  shop: string,
  proposed?: string,
): Promise<PlaceWarning[] | null> {
  try {
    const { rows } = await db.query<{ warnings: PlaceWarning[] }>(
      "select public.listing_warnings($1, $2, $3, $4) as warnings",
      [actor.userId, actor.sessionToken, shop, proposed ?? null],
    )
    return rows[0]!.warnings
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

/** City or hidden removes the stored point from every public answer (ADR-0005); exact needs a point. */
export const setPrecision = (
  db: Db,
  actor: Actor,
  shop: string,
  seen: Precision,
  target: Precision,
  reason: string,
) =>
  outcome(
    db.query<{ outcome: string }>(
      "select public.change_listing_precision($1, $2, $3, $4, $5, $6) as outcome",
      [actor.userId, actor.sessionToken, shop, seen, target, reason],
    ),
  )

// Ticket 31 (FR-019, FR-035; TEST-SEAMS S6, S2): through the functions of migration 0030, which run as listing_curator
// and check the actor's role and stepped-up session as those above do.

/** A published listing closed or withdrawn: its slugs answer 410, naming no shop. `reports`: a removal request waits. */
export async function archiveListing(
  db: Db,
  actor: Actor,
  shop: string,
  reason: string,
): Promise<Outcome | "reports"> {
  try {
    const { rows } = await db.query<{ outcome: "done" | "conflict" | "reports" }>(
      "select public.archive_listing($1, $2, $3, $4) as outcome",
      [actor.userId, actor.sessionToken, shop, reason],
    )
    return rows[0]!.outcome
  } catch (error) {
    return refusal(error)
  }
}

/** The statuses a duplicate may be merged from (a suppressed one keeps its 404; an archived one is closed). */
export const MERGEABLE = ["draft", "pending", "published"] as const satisfies ListingStatus[]
/**
 * As Outcome, plus claims: the duplicate has pending claims; owners: both listings have different owners; reports: a
 * removal or privacy request about the duplicate is open; target_reports: one about the listing kept waits;
 * target_removed: the listing kept was removed at someone's request (D-068).
 */
export type MergeOutcome =
  Outcome | "claims" | "owners" | "reports" | "target_reports" | "target_removed"

/**
 * Merges a duplicate into the listing with that slug: the duplicate is archived and its slugs redirect there once that
 * listing is published; the capability rows and owners it alone has move with it. `canonical` is that listing's id.
 */
export async function mergeListing(
  db: Db,
  actor: Actor,
  duplicate: string,
  seen: (typeof MERGEABLE)[number],
  canonicalSlug: string,
  reason: string,
): Promise<{ outcome: MergeOutcome; canonical?: string }> {
  try {
    const { rows } = await db.query<{ outcome: MergeOutcome; canonical: string | null }>(
      "select outcome, canonical from public.merge_listing($1, $2, $3, $4, $5, $6)",
      [actor.userId, actor.sessionToken, duplicate, seen, canonicalSlug, reason],
    )
    return { outcome: rows[0]!.outcome, canonical: rows[0]!.canonical ?? undefined }
  } catch (error) {
    return { outcome: refusal(error) }
  }
}

/** A new name, and the slug made from it; the old slug redirects to the new one. */
export async function renameListing(
  db: Db,
  actor: Actor,
  shop: string,
  seenSlug: string,
  name: string,
  reason: string,
): Promise<{ outcome: Outcome; slug?: string }> {
  try {
    const { rows } = await db.query<{ outcome: Outcome; slug: string | null }>(
      "select outcome, slug from public.rename_listing($1, $2, $3, $4, $5, $6)",
      [actor.userId, actor.sessionToken, shop, seenSlug, name, reason],
    )
    return { outcome: rows[0]!.outcome, slug: rows[0]!.slug ?? undefined }
  } catch (error) {
    return { outcome: refusal(error) }
  }
}

/** Every listing, archived ones too, for the admin pages; null when the actor is not staff with a step-up. */
export async function staffListings(db: Db, actor: Actor): Promise<StaffListing[] | null> {
  try {
    const { rows } = await db.query<StaffListing>(
      `select id, slug, name, place, listing_status as status, location_precision as precision,
              has_point as "hasPoint", status_reason as reason, status_changed_at as "changedAt",
              archived_at as "archivedAt"
       from public.staff_listings($1, $2)`,
      [actor.userId, actor.sessionToken],
    )
    return rows
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

// Ticket 32 (FR-034, FR-035, FR-023): the nominations queue and its decisions, through the functions of migration
// 0012, which run as nomination_reviewer and check the actor's role and live, stepped-up session as those above do.

export type StaffNomination = {
  id: string
  status: Enum<"submission_status">
  shopName: string
  place: string
  website: string | null
  identification: string | null
  context: string | null
  possibleDuplicateOf: string | null
  hintedShopId: string | null
  hintedShop: string | null
  wantsUpdates: boolean
  createdAt: string
  decidedAt: string | null
  reason: string | null
  note: string | null
  shopId: string | null
}

/** Every pending nomination, oldest first, then the 50 latest decisions; null when the actor is not staff. */
export async function staffNominations(db: Db, actor: Actor): Promise<StaffNomination[] | null> {
  try {
    const { rows } = await db.query<StaffNomination>(
      `select id, status, shop_name as "shopName", place, website, identification, context,
              possible_duplicate_of as "possibleDuplicateOf", hinted_shop_id as "hintedShopId",
              hinted_shop as "hintedShop", wants_updates as "wantsUpdates", created_at as "createdAt",
              decided_at as "decidedAt", decision_reason as reason, internal_note as note, shop_id as "shopId"
       from public.staff_nominations($1, $2)`,
      [actor.userId, actor.sessionToken],
    )
    return rows
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

export type Decision = "approved" | "rejected"

/**
 * Approves a pending nomination into a private draft listing, or rejects it, with a reason and an optional internal
 * note. `notify` is the address to tell about a rejection when the submitter asked to hear back; never the note.
 */
export async function decideSubmission(
  db: Db,
  actor: Actor,
  submission: string,
  decision: Decision,
  reason: string,
  note: string,
): Promise<{ outcome: Outcome; shop: string | null; notify: string | null }> {
  const none = { shop: null, notify: null }
  try {
    const { rows } = await db.query<{
      outcome: string
      shop: string | null
      notify: string | null
    }>("select * from public.decide_nomination($1, $2, $3, $4, $5, $6)", [
      actor.userId,
      actor.sessionToken,
      submission,
      decision,
      reason,
      note,
    ])
    const row = rows[0]!
    return row.outcome === "done"
      ? { ...row, outcome: "done" as const }
      : { outcome: "conflict" as const, ...none }
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === "42501") return { outcome: "refused", ...none }
    if (code === "22023") return { outcome: "invalid", ...none }
    throw error
  }
}

/** After a publish: who to tell that the profile is live, each returned once, with the listing's name and slug. */
export async function liveNotices(
  db: Db,
  actor: Actor,
  shop: string,
): Promise<{ email: string; name: string; slug: string }[]> {
  const { rows } = await db.query<{ email: string; name: string; slug: string }>(
    "select email, name, slug from public.nomination_live_notices($1, $2, $3)",
    [actor.userId, actor.sessionToken, shop],
  )
  return rows
}

/** The cache tags a change to this listing expires: its profile, and every slug lookup and list (ADR-0007 §3). */
export const publicTags = (shop: string) => [shopTag(shop), SHOPS_LIST_TAG, SITEMAP_TAG]

/**
 * D-068: a listing's privacy lock for its admin page: "removed" (an approved privacy removal, until an admin's review),
 * "open" (a removal or privacy request waits), or null. Null as well when the session is refused.
 */
export async function privacyState(db: Db, actor: Actor, shop: string) {
  try {
    const { rows } = await db.query<{ lock: "removed" | "open" | null }>(
      "select public.listing_privacy_state($1, $2, $3) as lock",
      [actor.userId, actor.sessionToken, shop],
    )
    return rows[0]!.lock
  } catch (error) {
    refusal(error)
    return null
  }
}

/**
 * D-068: an admin's documented review that republishing a privacy-removed listing is permissible (a reason of 20 to
 * 1,000 characters). It publishes nothing; an editor restores the listing afterwards. "none": nothing locked it.
 */
export async function reviewRepublication(db: Db, actor: Actor, shop: string, reason: string) {
  try {
    const { rows } = await db.query<{ n: number }>(
      "select public.review_republication($1, $2, $3, $4) as n",
      [actor.userId, actor.sessionToken, shop, reason],
    )
    return rows[0]!.n > 0 ? ("done" as const) : ("none" as const)
  } catch (error) {
    // The reason names a value erased from the listing (D-052): written without it, it is kept.
    if ((error as { message?: string }).message === "names_detail") return "names_detail" as const
    return refusal(error)
  }
}

/**
 * D-068 safeguards (migration 0042): whether a listing may re-create a business removed for privacy reasons and waits
 * for an admin's review. Staff learn only that much; null when the session is refused.
 */
export async function privacyFlag(db: Db, actor: Actor, shop: string) {
  try {
    const { rows } = await db.query<{ flagged: boolean }>(
      "select public.listing_privacy_flag($1, $2, $3) as flagged",
      [actor.userId, actor.sessionToken, shop],
    )
    return rows[0]!.flagged
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

export type PrivacyMatch = {
  removed: string
  name: string
  slug: string
  reasons: ("name" | "website" | "location")[]
  cleared: boolean
}

/** Admins only: the removed listings a listing plausibly re-creates, and why; null for anyone else. */
export async function privacyMatches(db: Db, actor: Actor, shop: string) {
  try {
    const { rows } = await db.query<PrivacyMatch>(
      "select removed, name, slug, reasons, cleared from public.listing_privacy_matches($1, $2, $3)",
      [actor.userId, actor.sessionToken, shop],
    )
    return rows
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

/** Admins only: records the documented review that a listing is not the removed business. */
export async function clearPrivacyMatch(
  db: Db,
  actor: Actor,
  shop: string,
  removed: string,
  reason: string,
): Promise<"done" | "refused" | "reason" | "names_detail" | "no_match"> {
  try {
    await db.query("select public.clear_privacy_match($1, $2, $3, $4, $5)", [
      actor.userId,
      actor.sessionToken,
      shop,
      removed,
      reason,
    ])
    return "done"
  } catch (error) {
    const { code, message } = error as { code?: string; message?: string }
    if (code === "42501") return "refused"
    if (
      code === "22023" &&
      (message === "reason" || message === "names_detail" || message === "no_match")
    )
      return message
    throw error
  }
}
