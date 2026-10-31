import { resolvePlace, type PlaceNames } from "@/lib/places"

// The Explore query as a URL (ticket 08, FR-008, TEST-SEAMS S1). Every search surface parses and serialises through
// here, so a link reproduces its results. Text (12), filters (13) and paging (15) add their own keys.
export type DiscoveryQuery = {
  place?: string // a gazetteer slug
}

export type ParsedQuery = {
  query: DiscoveryQuery
  /** What the visitor typed when it is not one known place. */
  placeInput?: string
  /** Places the input could mean, by slug, when it is ambiguous. */
  suggestions: string[]
  /** Some parameters were malformed or unknown and were skipped (COPY §5 "Malformed link"). */
  dropped: boolean
}

type SearchParams = Record<string, string | string[] | undefined>
const KNOWN = new Set(["place"])
// Campaign and click identifiers that links pick up on the way; they are not filters, so they are not reported.
const TRACKING = /^(utm_[a-z]+|fbclid|gclid|msclkid|mc_cid|mc_eid|ref)$/
const MAX_PLACE = 80

/** Reads a query from URL parameters. Never throws: anything it cannot use is dropped and reported. */
export function parseQuery(params: SearchParams, places: PlaceNames[]): ParsedQuery {
  const parsed: ParsedQuery = { query: {}, suggestions: [], dropped: false }
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue
    if (TRACKING.test(key)) continue
    if (!KNOWN.has(key) || (Array.isArray(value) && value.length > 1)) parsed.dropped = true
  }
  const raw = [params.place].flat()[0]?.trim()
  if (!raw) return parsed
  if (raw.length > MAX_PLACE) return { ...parsed, dropped: true }
  const bySlug = places.find((p) => p.slug === raw)
  const resolved = bySlug ? { place: bySlug.slug, suggestions: [] } : resolvePlace(raw, places)
  if (resolved.place) parsed.query.place = resolved.place
  else {
    parsed.placeInput = raw
    parsed.suggestions = resolved.suggestions
  }
  return parsed
}

/** The URL query string for a query: known keys only, in a fixed order, so equal queries give equal links. */
export function serializeQuery(query: DiscoveryQuery): string {
  const params = new URLSearchParams()
  if (query.place) params.set("place", query.place)
  return params.toString()
}

/** The Explore URL for a query. */
export const exploreHref = (query: DiscoveryQuery) => {
  const search = serializeQuery(query)
  return search ? `/explore?${search}` : "/explore"
}
