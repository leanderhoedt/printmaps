import "server-only"

import { publicDb } from "@/lib/db/pool"

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** True only for a published listing's current slug. Unknown, unpublished and suppressed slugs look the same (FR-019). */
export async function isPublishedSlug(slug: string): Promise<boolean> {
  if (!SLUG.test(slug)) return false
  try {
    const { rowCount } = await publicDb().query(
      "select 1 from public.public_shops where slug = $1 limit 1",
      [slug],
    )
    return rowCount === 1
  } catch (error) {
    throw new Error(
      `Listing status query failed: ${error instanceof Error ? error.message : error}`,
    )
  }
}
