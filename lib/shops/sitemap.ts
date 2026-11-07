import { cacheLife, cacheTag } from "next/cache"

import { publicDb } from "@/lib/db/pool"
import { SITEMAP_TAG } from "@/lib/shops/cache-tags"

/**
 * The published profiles for the sitemap (ticket 30, FR-042): read from the published projection only, so a draft,
 * a suppressed or an archived listing is never there. Cached under the sitemap's tag, which every listing change
 * expires (`publicTags` in lib/listings.ts).
 */
export async function publishedProfiles(): Promise<{ slug: string; updated: Date | null }[]> {
  "use cache"
  cacheLife("hours")
  cacheTag(SITEMAP_TAG)
  const { rows } = await publicDb().query<{ slug: string; updated: Date | null }>(
    `select slug, greatest(last_owner_update_at, last_checked_at) as updated
     from public.public_shops order by slug`,
  )
  return rows
}
