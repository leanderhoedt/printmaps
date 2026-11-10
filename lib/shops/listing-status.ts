import "server-only"

import { z } from "zod"

import { publicDb } from "@/lib/db/pool"

/** A listing slug's form. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Ticket 31 (FR-019): what /shops/<slug> answers. `published`: the profile; `moved`: a 308 to `target` (a past slug, or a
 * merged duplicate's, of a published listing); `gone`: the 410 of an archived listing, which names no shop; null: the
 * same 404 as an unknown slug (drafts, pending and suppressed listings, anything never published).
 */
export async function listingAt(
  slug: string,
): Promise<{ outcome: "published" | "moved" | "gone"; target: string | null } | null> {
  if (!SLUG.test(slug)) return null
  try {
    const { rows } = await publicDb().query<{
      outcome: "published" | "moved" | "gone"
      target: string | null
    }>("select outcome, target from public.resolve_listing_slug($1)", [slug])
    return rows[0] ?? null
  } catch (error) {
    throw new Error(`Listing slug query failed: ${error instanceof Error ? error.message : error}`)
  }
}

/** True only for a published listing's current slug. Unknown, unpublished and suppressed slugs look the same (FR-019). */
export const isPublishedSlug = (slug: string) =>
  exists(slug, "select 1 from public.public_shops where slug = $1 limit 1")

/** True only while a published listing is unclaimed: its claim pages exist (ticket 33). */
export const isClaimableSlug = (slug: string) =>
  exists(
    slug,
    "select 1 from public.public_shops where slug = $1 and claim_status = 'unclaimed' limit 1",
  )

/** True only for a published listing's id: its report page exists (ticket 38). */
export const isPublishedId = (id: string) =>
  exists(
    id,
    "select 1 from public.public_shops where id = $1 limit 1",
    (v) => z.uuid().safeParse(v).success,
  )

/** Whether the query finds a row for the key; a key of the wrong form never reaches the database. */
async function exists(
  key: string,
  sql: string,
  valid = (v: string) => SLUG.test(v),
): Promise<boolean> {
  if (!valid(key)) return false
  try {
    const { rowCount } = await publicDb().query(sql, [key])
    return rowCount === 1
  } catch (error) {
    throw new Error(
      `Listing status query failed: ${error instanceof Error ? error.message : error}`,
    )
  }
}
