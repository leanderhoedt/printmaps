import "server-only"

import { cacheLife, cacheTag } from "next/cache"
import { cache } from "react"

import { CLIENT_TYPE, isClientType, TRADE } from "@/lib/client-types"
import { publicDb } from "@/lib/db/pool"
import { report } from "@/lib/monitoring"
import { normalize, slugify } from "@/lib/places"

import { FACETS, type Facet, type FacetOption, type FacetOptions } from "./query"

// What Explore can filter by (ticket 13, FR-007, D-035): the active taxonomy terms per facet, a group such as Offset as
// one choice standing for its active members (OR), in the taxonomy's order, and the gazetteer's regions, each in its
// country (geo-expansion ticket 03). Inactive terms never appear: their definitions are not approved yet. Changes only
// with a taxonomy or gazetteer sync. Ticket 62: the trade switch, offered while the client type `trade` is active and
// a published listing reports it, so it never offers a filter that can only find nothing
// (TAXONOMY-DECISIONS-2026-11-14 §6).

type Term = {
  id: string
  label: string
  group_id: string | null
  /** The NL and FR aliases a native reviewer has checked, one by one (Q6, D-062): the only ones search reads. */
  reviewed_aliases?: string[]
} & ({ kind: Facet } | { kind: typeof CLIENT_TYPE })

/**
 * Turns active terms into facet options: an ungrouped term stands alone; a group appears once, where its first term
 * does. A client type is never a chip: `trade` offers the trade switch.
 */
export function facetOptionsOf(terms: Term[], groups: { id: string; label: string }[]) {
  const options: Omit<FacetOptions, "region"> = {
    ...(Object.fromEntries(FACETS.map((f) => [f, [] as FacetOption[]])) as Record<
      Facet,
      FacetOption[]
    >),
    trade: false,
  }
  for (const term of terms) {
    if (isClientType(term)) {
      if (term.id === TRADE) options.trade = true
      continue
    }
    const list = options[term.kind]
    const aliases = term.reviewed_aliases ?? []
    const member = { id: term.id, label: term.label, ...(aliases.length && { aliases }) }
    if (!term.group_id) {
      list.push({ id: member.id, label: member.label, members: [member] })
      continue
    }
    const group = list.find((o) => o.id === term.group_id)
    if (group) group.members.push(member)
    else
      list.push({
        id: term.group_id,
        label: groups.find((g) => g.id === term.group_id)?.label ?? term.label,
        members: [member],
      })
  }
  return options
}

/**
 * A region's slug for links: "Flemish Region" → "flemish-region", ASCII like a place's (`slugify`, one rule). A name with
 * no ASCII letter keeps its own letters ("αττικη") until ticket 07 decides names in other scripts.
 */
export const regionSlug = (name: string) => slugify(name) || normalize(name).replace(/\s+/g, "-")

/**
 * The region filter's values (ticket 03, ADR-0012 §6): one per region and country, so a name used in two countries
 * gives two values. Any country's region gets its code after its name (`limburg-nl`), except Belgium's: ADR-0012 §6
 * keeps "today's Belgian ids" (`flemish-region`), which links, the API and filters.spec.ts carry, and Belgium is the
 * only country whose regions were filters before this rule, so it is a rule of this code, not a setting of a country.
 * Once the regions span several countries, each label names its country ("Limburg, Netherlands").
 */
export function regionOptions(rows: { country: string; region: string; country_name: string }[]) {
  const several = new Set(rows.map((r) => r.country)).size > 1
  return rows.map((r) => ({
    id:
      r.country === "BE"
        ? regionSlug(r.region)
        : `${regionSlug(r.region)}-${r.country.toLowerCase()}`,
    label: several ? `${r.region}, ${r.country_name}` : r.region,
    country: r.country,
    name: r.region,
  }))
}

/** The taxonomy's facets and the gazetteer's regions: they change only with a sync, so they are cached. */
async function syncedFacetOptions(): Promise<FacetOptions> {
  "use cache"
  // Hours, not days: a taxonomy sync (an alias activated or withdrawn, a term approved) reaches the site in about an hour
  // (Next.js serves the old list until it revalidates, then refreshes it), without a redeploy (D-062).
  cacheLife("hours")
  cacheTag("taxonomy", "places")
  const db = publicDb()
  const [terms, groups, regions] = await Promise.all([
    db.query<Term>(
      "select id, kind, label, group_id, reviewed_aliases from public.taxonomy_terms where active order by kind, sort, id",
    ),
    db.query<{ id: string; label: string }>("select id, label from public.taxonomy_groups"),
    // By index, one probe per region (migration 0051), never every place.
    db.query<{ country: string; region: string; country_name: string }>(
      "select country, region, country_name from public.place_regions()",
    ),
  ])
  return { ...facetOptionsOf(terms.rows, groups.rows), region: regionOptions(regions.rows) }
}

/**
 * What Explore can filter by. The trade switch also needs a published listing that reports the client type, and a
 * listing change expires that at runtime, so it is read live, never in `"use cache"` (ADR-0007 amendment of 2026-11-19,
 * D-078): suppressing the last such shop withdraws the switch on every server at once. React's `cache` shares one read
 * within a request, so a page and its metadata agree, as the profile's do. A failed live check offers no switch rather
 * than failing the caller: with the database down, the page's own reads still show the error page, while its metadata,
 * from the cached taxonomy, keeps the page's title (tests/e2e/backend-failure.spec.ts).
 */
export const getFacetOptions = cache(async function getFacetOptions(): Promise<FacetOptions> {
  try {
    const facets = await syncedFacetOptions()
    if (!facets.trade) return facets
    const reported = await publicDb()
      .query<{ reported: boolean }>(
        "select exists (select from public.public_shop_capabilities where term_id = $1) as reported",
        [TRADE],
      )
      .then(({ rows }) => rows[0]?.reported === true)
      .catch((error: unknown) => (report({ event: "facet_trade_check_failed", error }), false))
    return reported ? facets : { ...facets, trade: false }
  } catch (error) {
    throw new Error(`Facet options failed: ${error instanceof Error ? error.message : error}`)
  }
})
