import "server-only"

import type { Db } from "@/lib/db/pool"
import type { Enum } from "@/lib/db/types"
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
/** done; conflict: someone changed it first; invalid: no such change, or a reason out of bounds; refused: not staff. */
export type Outcome = "done" | "conflict" | "invalid" | "refused"

/**
 * The one status change each status allows (the database holds the same table and decides): a draft or pending
 * listing is published, a published one suppressed, a suppressed one restored. Archiving is ticket 31's.
 */
export const STATUS_CHANGE = {
  draft: "publish",
  pending: "publish",
  published: "suppress",
  suppressed: "restore",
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
}

async function outcome(run: Promise<{ rows: { outcome: string }[] }>): Promise<Outcome> {
  try {
    return (await run).rows[0]!.outcome === "done" ? "done" : "conflict"
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === "42501") return "refused"
    if (code === "22023") return "invalid"
    throw error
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

/** Every listing but archived ones, for the admin pages; null when the actor is not staff with a step-up. */
export async function staffListings(db: Db, actor: Actor): Promise<StaffListing[] | null> {
  try {
    const { rows } = await db.query<StaffListing>(
      `select id, slug, name, place, listing_status as status, location_precision as precision,
              has_point as "hasPoint", status_reason as reason, status_changed_at as "changedAt"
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
