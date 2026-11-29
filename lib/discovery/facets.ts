import "server-only"

import { cacheLife, cacheTag } from "next/cache"

import { publicDb } from "@/lib/db/pool"
import { normalize } from "@/lib/places"

import { FACETS, TRADE, type Facet, type FacetOption, type FacetOptions } from "./query"

// What Explore can filter by (ticket 13, FR-007, D-035): the active taxonomy terms per facet, a group such as Offset as
// one choice standing for its active members (OR), in the taxonomy's order, and the gazetteer's regions. Inactive terms
// never appear: their definitions are not approved yet. Changes only with a taxonomy or gazetteer sync. Ticket 62: the
// trade switch, offered while the client type `trade` is active and a published listing reports it, so it never offers
// a filter that can only find nothing (TAXONOMY-DECISIONS-2026-11-14 §6).

type Term = {
  id: string
  kind: Facet | "client_type"
  label: string
  group_id: string | null
  /** The NL and FR aliases a native reviewer has checked, one by one (Q6, D-062): the only ones search reads. */
  reviewed_aliases?: string[]
}

/**
 * Turns active terms into facet options: an ungrouped term stands alone; a group appears once, where its first term
 * does. A client type is never a chip: `trade` offers the trade switch.
 */
export function facetOptionsOf(
  terms: Term[],
  groups: { id: string; label: string }[],
): Record<Facet, FacetOption[]> & Pick<FacetOptions, "trade"> {
  const options: Record<Facet, FacetOption[]> & Pick<FacetOptions, "trade"> = Object.fromEntries(
    FACETS.map((f) => [f, [] as FacetOption[]]),
  ) as Record<Facet, FacetOption[]>
  for (const term of terms) {
    if (term.kind === "client_type") {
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

/** A region's slug for links: "Flemish Region" → "flemish-region". */
export const regionSlug = (name: string) => normalize(name).trim().replace(/\s+/g, "-")

export async function getFacetOptions(): Promise<FacetOptions> {
  "use cache"
  // Hours, not days: a taxonomy sync (an alias activated or withdrawn, a term approved) reaches the site in about an hour
  // (Next.js serves the old list until it revalidates, then refreshes it), without a redeploy (D-062).
  cacheLife("hours")
  cacheTag("taxonomy", "places")
  const db = publicDb()
  try {
    const [terms, groups, regions] = await Promise.all([
      db.query<Term>(
        `select id, kind, label, group_id, reviewed_aliases from public.taxonomy_terms t
         where active and (kind <> 'client_type'
                           or exists (select from public.public_shop_capabilities c where c.term_id = t.id))
         order by kind, sort, id`,
      ),
      db.query<{ id: string; label: string }>("select id, label from public.taxonomy_groups"),
      db.query<{ region: string }>(
        "select distinct region from public.places where region is not null order by region",
      ),
    ])
    return {
      ...facetOptionsOf(terms.rows, groups.rows),
      region: regions.rows.map((r) => ({ id: regionSlug(r.region), label: r.region })),
    }
  } catch (error) {
    throw new Error(`Facet options failed: ${error instanceof Error ? error.message : error}`)
  }
}
