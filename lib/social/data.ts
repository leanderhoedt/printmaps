import "server-only"

import { activeCapability, definitionApproved } from "@/lib/capabilities"
import { lint } from "@/lib/content-rules"
import { publicDb } from "@/lib/db/pool"
import { isDemoMode } from "@/lib/demo-mode"
import type { Search } from "@/lib/discovery/query"
import { searchShops } from "@/lib/discovery/search"
import { evidenceLabel, provisionLabel } from "@/lib/shops/capability-labels"

// Ticket 43 (FR-041, FR-040, docs/04): what the social templates say, read as any visitor reads: the published
// projections and the discovery search, so every number is the search's own count and every position a public one (an
// exact listing's published point, a city-level listing's place; a hidden listing has none). Nothing private, no
// contact data.

/** A position on the plate: approximate for a city-level listing (the dashed marker). */
export type Marker = { lng: number; lat: number; approximate: boolean }

/** The places with published shops, for the editor's choice. */
export async function socialPlaces(): Promise<{ slug: string; name: string; shops: number }[]> {
  const { rows } = await publicDb().query<{ slug: string; name: string; shops: number }>(
    `select s.place_slug as slug, p.name_en as name, count(*)::int as shops
     from public.public_shops s join public.places p on p.slug = s.place_slug
     group by 1, 2 order by 2`,
  )
  return rows
}

/** The active terms of a kind, for the editor's choice. */
export async function socialTerms(kind: "process" | "finishing") {
  const { rows } = await publicDb().query<{ id: string; label: string }>(
    "select id, label from public.taxonomy_terms where active and kind = $1 order by sort, label",
    [kind],
  )
  return rows
}

/** The published shops, by name, for a spotlight. */
export async function socialShops() {
  const { rows } = await publicDb().query<{ slug: string; name: string }>(
    "select slug, name from public.public_shops order by name, slug",
  )
  return rows
}

const demo = (shops: { isDemo: boolean }[]) =>
  isDemoMode(process.env.DEMO_MODE) || shops.some((s) => s.isDemo)

export type PrintMap = {
  place: string
  /** Published shops in the place (the place page's list and count). */
  shops: number
  /** Of those, how many report `process` in-house. */
  inHouse: number
  process: string
  markers: Marker[]
  demo: boolean
}

/** A city's Print Map: its own published shops, how many report a process in-house, and their public positions. */
export async function printMap(place: string, process: string): Promise<PrintMap | null> {
  const term = await activeCapability(process)
  if (!term || term.kind !== "process") return null
  const scope = { place, radiusKm: 0, sort: "relevance" as const }
  const [all, inHouse] = await Promise.all([
    searchShops({ ...scope, pageSize: 50 }),
    searchShops({ ...scope, pageSize: 1, terms: { process: [term.id] }, inHouse: true }),
  ])
  // A listing unpublished between the reads leaves a total without rows: nothing to draw, never an error.
  const first = all.shops[0]
  if (!all.total || !first) return null
  return {
    place: first.place,
    shops: all.total,
    inHouse: inHouse.total,
    process: term.label,
    // ponytail: the first 50 shops' positions; a city past 50 shops needs the plate to read them all.
    markers: all.shops.flatMap((s) =>
      s.marker ? [{ ...s.marker, approximate: s.precision !== "exact" }] : [],
    ),
    demo: demo(all.shops),
  }
}

export type FinishingFinder = {
  place: string | null
  label: string
  /** The definition, only when approved (in demo mode an active draft too, D-035). */
  definition: string | null
  total: number
  shops: { name: string; provision: string; evidence: string }[]
  markers: Marker[]
  demo: boolean
}

/** A finishing, its definition, and the first shops that report it (in a place, or anywhere), each with its label. */
export async function finishingFinder(
  finishing: string,
  place: string | null,
): Promise<FinishingFinder | null> {
  const term = await activeCapability(finishing)
  if (!term || term.kind !== "finishing") return null
  const [results, approved] = await Promise.all([
    searchShops({
      ...(place ? { place, radiusKm: 0 } : { radiusKm: null }),
      sort: "relevance",
      pageSize: 3, // three rows fit the post under the definition (the total is shown)
      terms: { finishing: [term.id] },
    }),
    definitionApproved(term.id, term.kind),
  ])
  if (!results.total || !results.shops.length) return null
  return {
    place: place ? (results.shops[0]?.place ?? null) : null,
    label: term.label,
    definition: approved || isDemoMode(process.env.DEMO_MODE) ? term.definition : null,
    total: results.total,
    // Each card leads with the searched finishing (ticket 41), so its first capability is this one, with its label.
    shops: results.shops.flatMap((s) => {
      const c = s.capabilities[0]
      return c && c.id === term.id
        ? [{ name: s.name, provision: provisionLabel(c.provision), evidence: evidenceLabel(c) }]
        : []
    }),
    markers: results.shops.flatMap((s) =>
      s.marker ? [{ ...s.marker, approximate: s.precision !== "exact" }] : [],
    ),
    demo: demo(results.shops),
  }
}

export const HEADLINE_MAX = 60

/**
 * A headline within the brand's rules: at most 60 characters, no figure (every number on an image is the database's:
 * no "500 shops", no "#1"), and nothing COPY §9 and §12 rule out.
 */
export const headlineAllowed = (headline: string) =>
  headline.length <= HEADLINE_MAX && !/[0-9#]/.test(headline) && lint(headline).length === 0

/**
 * A shop's own public position for its share image (ticket 45): its published point when exact, its place's reference
 * point when city-level (approximate), nothing when hidden. Read from the search, as the map reads it.
 */
export async function shopMarker(shop: { id: string; placeSlug: string }): Promise<Marker | null> {
  // The place's shops by name, page by page, until this one (a pilot place holds a few pages at most).
  let cursor: Search["cursor"]
  for (let page = 0; page < 20; page++) {
    const { shops, next } = await searchShops({
      place: shop.placeSlug,
      radiusKm: 0,
      sort: "name",
      pageSize: 50,
      cursor,
    })
    const found = shops.find((s) => s.id === shop.id)
    if (found)
      return found.marker ? { ...found.marker, approximate: found.precision !== "exact" } : null
    if (!next) return null
    cursor = next
  }
  return null
}
