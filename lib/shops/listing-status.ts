import "server-only"

import { publicDb } from "@/lib/db/pool"

/** A listing slug's form. */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** True only for a published listing's current slug. Unknown, unpublished and suppressed slugs look the same (FR-019). */
export const isPublishedSlug = (slug: string) =>
  exists(slug, "select 1 from public.public_shops where slug = $1 limit 1")

/** True only while a published listing is unclaimed: its claim pages exist (ticket 33). */
export const isClaimableSlug = (slug: string) =>
  exists(
    slug,
    "select 1 from public.public_shops where slug = $1 and claim_status = 'unclaimed' limit 1",
  )

async function exists(slug: string, sql: string): Promise<boolean> {
  if (!SLUG.test(slug)) return false
  try {
    const { rowCount } = await publicDb().query(sql, [slug])
    return rowCount === 1
  } catch (error) {
    throw new Error(
      `Listing status query failed: ${error instanceof Error ? error.message : error}`,
    )
  }
}
