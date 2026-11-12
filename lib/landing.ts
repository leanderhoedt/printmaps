import "server-only"

import { publicDb } from "@/lib/db/pool"
import type { FacetOptions } from "@/lib/discovery/query"
import { placePath } from "@/lib/places"

/*
 * Ticket 23 (FR-001, FR-003, COPY §3): what the landing says about the atlas, read from published listings only (the
 * public projection), never written in: how many, when one last changed, which processes and places to start with.
 * Uncached, like every public list (ADR-0007): a published or suppressed listing shows at once.
 */
export type LandingFacts = {
  /** Published listings in Belgium (the count line says "in Belgium"). */
  total: number
  /**
   * The newest check, owner update or confirmation of a published Belgian listing (YYYY-MM-DD), or null: when its facts
   * were last confirmed, which publishing alone does not do (the public projection keeps no publication date).
   */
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
  const [summary, counts, places] = await Promise.all([
    publicDb().query<{ total: number; demo: boolean | null; last: string | null }>(
      `select count(*)::int as total, bool_or(is_demo) as demo,
              max(greatest(last_checked_at, last_owner_update_at, owner_confirmed_at))::text as last
       from public.public_shops where country = 'BE'`,
    ),
    publicDb().query<{ id: string; shops: number }>(
      `select c.term_id as id, count(distinct c.shop_id)::int as shops
       from public.public_shop_capabilities c join public.public_shops s on s.id = c.shop_id
       where c.kind = 'process' and s.country = 'BE' group by c.term_id`,
    ),
    publicDb().query<{ slug: string; name: string; country: string; shops: number }>(
      `select p.slug, p.name_en as name, p.country, count(*)::int as shops
       from public.public_shops s join public.places p on p.slug = s.place_slug
       where s.country = 'BE' group by p.slug, p.name_en, p.country
       order by shops desc, p.name_en limit $1`,
      [SHOWN_CITIES],
    ),
  ])
  const { total, demo, last } = summary.rows[0]!
  // A chip names one active term; Explore filters by a group's member on its own too (TEST-SEAMS S1).
  const labels = new Map(facets.process.flatMap((o) => o.members.map((t) => [t.id, t.label])))
  const processes = counts.rows
    .filter((c) => labels.has(c.id))
    .sort((a, b) => b.shops - a.shops || a.id.localeCompare(b.id))
    .slice(0, SHOWN_PROCESSES)
    .map((c) => ({ ...c, label: labels.get(c.id)! }))
  const cities = places.rows.map((p) => ({
    href: placePath(p.country, p.slug),
    name: p.name,
    shops: p.shops,
  }))
  return { total, lastUpdated: last, demo: Boolean(demo), processes, cities }
}
