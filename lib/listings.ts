import "server-only"

import type { Db } from "@/lib/db/pool"
import type { Enum } from "@/lib/db/types"
import { SHOPS_LIST_TAG, shopTag } from "@/lib/shops/cache-tags"

// Ticket 25 (FR-019, FR-034, FR-035, FR-048; TEST-SEAMS S2): publish, suppress and restore a listing, and change its
// location precision, through the database functions of migration 0009. They run as listing_publisher, check the
// actor's role and this session's second-factor step-up, apply only if the listing is still in the state the editor
// saw, and write the audit event in the same transaction. The caller (a Server Action) checks the full staff decision
// first and then expires `publicTags` (ADR-0007 §3, FR-048).

export type ListingStatus = Enum<"listing_status">
export type Precision = Enum<"location_precision">
/** The staff member acting, and the Better Auth session that entered a code. */
export type Actor = { userId: string; sessionId: string }
/** done; conflict: someone changed it first; invalid: no such change, or a reason out of bounds; refused: not staff. */
export type Outcome = "done" | "conflict" | "invalid" | "refused"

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

function changeStatus(
  db: Db,
  actor: Actor,
  shop: string,
  seen: ListingStatus,
  target: ListingStatus,
  reason: string,
) {
  return outcome(
    db.query<{ outcome: string }>(
      "select public.change_listing_status($1, $2, $3, $4, $5, $6) as outcome",
      [actor.userId, actor.sessionId, shop, seen, target, reason],
    ),
  )
}

/** A draft or pending listing goes public. An exact listing needs a point. */
export const publish = (db: Db, actor: Actor, shop: string, seen: ListingStatus, reason: string) =>
  changeStatus(db, actor, shop, seen, "published", reason)

/** A published listing leaves every public surface; it answers as one that never existed (FR-019). */
export const suppress = (db: Db, actor: Actor, shop: string, reason: string) =>
  changeStatus(db, actor, shop, "published", "suppressed", reason)

/** A suppressed listing comes back. */
export const restore = (db: Db, actor: Actor, shop: string, reason: string) =>
  changeStatus(db, actor, shop, "suppressed", "published", reason)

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
      [actor.userId, actor.sessionId, shop, seen, target, reason],
    ),
  )

/** Every listing but archived ones, for the admin pages; null when the actor is not staff with a step-up. */
export async function staffListings(db: Db, actor: Actor): Promise<StaffListing[] | null> {
  try {
    const { rows } = await db.query<StaffListing>(
      `select id, slug, name, place, listing_status as status, location_precision as precision,
              has_point as "hasPoint", status_reason as reason, status_changed_at as "changedAt"
       from public.staff_listings($1, $2)`,
      [actor.userId, actor.sessionId],
    )
    return rows
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

/** The cache tags a change to this listing expires: its profile, and every slug lookup and list (ADR-0007 §3). */
export const publicTags = (shop: string) => [shopTag(shop), SHOPS_LIST_TAG]
