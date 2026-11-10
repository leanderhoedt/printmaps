import "server-only"

import { cacheLife, cacheTag } from "next/cache"

import { publicDb } from "@/lib/db/pool"
import { normalize } from "@/lib/places"

import { FACETS, type Facet, type FacetOption, type FacetOptions } from "./query"

// What Explore can filter by (ticket 13, FR-007, D-035): the active taxonomy terms per facet, a group such as Offset as
// one choice standing for its active members (OR), in the taxonomy's order, and the gazetteer's regions. Inactive terms
// never appear: their definitions are not approved yet. Changes only with a taxonomy or gazetteer sync.

type Term = {
  id: string
  kind: Facet | "client_type"
  label: string
  group_id: string | null
  /** The NL and FR aliases: search reads them only once a reviewer has checked them (Q6, ticket 19). */
  aliases_nl?: string[]
  aliases_fr?: string[]
  aliases_reviewed?: boolean
}

/** Turns active terms into facet options: an ungrouped term stands alone; a group appears once, where its first term does. */
export function facetOptionsOf(terms: Term[], groups: { id: string; label: string }[]) {
  const options = Object.fromEntries(FACETS.map((f) => [f, [] as FacetOption[]])) as Record<
    Facet,
    FacetOption[]
  >
  for (const term of terms) {
    if (term.kind === "client_type") continue // "Serves the trade" is ticket 62's
    const list = options[term.kind]
    const aliases = term.aliases_reviewed
      ? [...(term.aliases_nl ?? []), ...(term.aliases_fr ?? [])]
      : []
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
  cacheLife("days")
  cacheTag("taxonomy", "places")
  const db = publicDb()
  try {
    const [terms, groups, regions] = await Promise.all([
      db.query<Term>(
        "select id, kind, label, group_id, aliases_nl, aliases_fr, aliases_reviewed from public.taxonomy_terms where active order by kind, sort, id",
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
