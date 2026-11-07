import "server-only"

import { publicDb } from "@/lib/db/pool"

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * True only for a published listing's current slug. Unknown, unpublished and suppressed slugs look the same (FR-019).
 * With `unclaimed`, also only while nobody manages it: a claim page exists for unclaimed listings only (ticket 33).
 */
export async function isPublishedSlug(slug: string, unclaimed = false): Promise<boolean> {
  if (!SLUG.test(slug)) return false
  try {
    const { rowCount } = await publicDb().query(
      `select 1 from public.public_shops
       where slug = $1 and (not $2 or claim_status = 'unclaimed') limit 1`,
      [slug, unclaimed],
    )
    return rowCount === 1
  } catch (error) {
    throw new Error(
      `Listing status query failed: ${error instanceof Error ? error.message : error}`,
    )
  }
}
