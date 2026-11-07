import "server-only"

import { publicDb } from "@/lib/db/pool"

/**
 * The published profiles' slugs for the sitemap (ticket 30, FR-042, FR-019): read from the published projection only, so
 * a draft, a suppressed or an archived listing is never there. Not cached, like every list (ADR-0007 amendment,
 * 2026-11-07): a cache would expire on the instance that took the change and keep a suppressed shop listed on the
 * others. One small query, which crawlers ask for rarely.
 */
export async function publishedSlugs(): Promise<string[]> {
  const { rows } = await publicDb().query<{ slug: string }>(
    "select slug from public.public_shops order by slug",
  )
  return rows.map((r) => r.slug)
}
