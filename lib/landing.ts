import "server-only"

import { publicDb } from "@/lib/db/pool"
import type { FacetOptions } from "@/lib/discovery/query"
import { readGazetteer } from "@/lib/gazetteer"
import { publishedCountsByPlace } from "@/lib/place-pages"

/*
 * Ticket 23 (FR-001, FR-003, COPY §3): what the landing says about the atlas, read from published listings only (the
 * public projection), never written in: how many, when one last changed, which processes and places to start with.
 * Uncached, like every public list (ADR-0007): a published or suppressed listing shows at once.
 */
export type LandingFacts = {
  /** Published listings; the count line's {n}. */
  total: number
  /** The newest check, owner update or confirmation of a published listing (YYYY-MM-DD), or null. */
  lastUpdated: string | null
  demo: boolean
  /** Active processes with published shops, most first, counted as Explore's filter finds them (any provision). */
  processes: { id: string; label: string; shops: number }[]
  /** Places with published shops, most first; each links to its place page, which lists exactly these. */
  cities: { href: string; name: string; shops: number }[]
}

const SHOWN_PROCESSES = 6
const SHOWN_CITIES = 4

export async function landingFacts(facets: FacetOptions): Promise<LandingFacts> {
  const [summary, counts, places, byPlace] = await Promise.all([
    publicDb().query<{ total: number; demo: boolean | null; last: string | null }>(
      `select count(*)::int as total, bool_or(is_demo) as demo,
              max(greatest(last_checked_at, last_owner_update_at, owner_confirmed_at))::text as last
       from public.public_shops`,
    ),
    publicDb().query<{ id: string; shops: number }>(
      `select term_id as id, count(distinct shop_id)::int as shops
       from public.public_shop_capabilities where kind = 'process' group by term_id`,
    ),
    readGazetteer(publicDb()),
    publishedCountsByPlace(),
  ])
  const { total, demo, last } = summary.rows[0]!
  // A chip names one active term; Explore filters by a group's member on its own too (TEST-SEAMS S1).
  const labels = new Map(facets.process.flatMap((o) => o.members.map((t) => [t.id, t.label])))
  const processes = counts.rows
    .filter((c) => labels.has(c.id))
    .sort((a, b) => b.shops - a.shops || a.id.localeCompare(b.id))
    .slice(0, SHOWN_PROCESSES)
    .map((c) => ({ ...c, label: labels.get(c.id)! }))
  const cities = (places ?? [])
    .map((p) => ({
      href: `/places/${p.country.toLowerCase()}/${p.slug}`,
      name: p.name_en,
      shops: byPlace.get(p.slug) ?? 0,
    }))
    .filter((p) => p.shops > 0)
    .sort((a, b) => b.shops - a.shops || a.name.localeCompare(b.name))
    .slice(0, SHOWN_CITIES)
  return { total, lastUpdated: last, demo: Boolean(demo), processes, cities }
}
