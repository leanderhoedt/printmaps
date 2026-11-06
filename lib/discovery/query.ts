import { resolvePlace, type PlaceNames } from "@/lib/places"

// The Explore query as a URL (ticket 08, FR-008, TEST-SEAMS S1). Every search surface parses and serialises through
// here, so a link reproduces its results. Text (12), filters (13) and paging (15) add their own keys.

/**
 * How far a place search reaches (ticket 89, D-045): the place's own shops plus those within this many km of its
 * centre by ranking distance, widening step by step to everywhere. The default stays out of the link.
 */
export const SCOPES = [15, 30, 60, "all"] as const
export type Scope = (typeof SCOPES)[number]
export const DEFAULT_SCOPE: Scope = 15
/** The next wider scope, or null when the search already reaches everywhere. */
export const widerScope = (scope: Scope): Scope | null => SCOPES[SCOPES.indexOf(scope) + 1] ?? null

export type DiscoveryQuery = {
  place?: string // a gazetteer slug
  within?: Scope // only with a place; absent means DEFAULT_SCOPE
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
const KNOWN = new Set(["place", "within"])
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
  // A scope only means something for a place search; one the page does not offer is reported.
  const scope =
    params.within === undefined ? undefined : SCOPES.find((s) => String(s) === params.within)
  if (params.within !== undefined && (!scope || !raw)) parsed.dropped = true
  if (!raw) return parsed
  if (raw.length > MAX_PLACE) return { ...parsed, dropped: true }
  const bySlug = places.find((p) => p.slug === raw)
  const resolved = bySlug ? { place: bySlug.slug, suggestions: [] } : resolvePlace(raw, places)
  if (resolved.place) {
    parsed.query.place = resolved.place
    if (scope && scope !== DEFAULT_SCOPE) parsed.query.within = scope
  } else {
    parsed.placeInput = raw
    parsed.suggestions = resolved.suggestions
  }
  return parsed
}

/** The URL query string for a query: known keys only, in a fixed order, so equal queries give equal links. */
export function serializeQuery(query: DiscoveryQuery): string {
  const params = new URLSearchParams()
  if (query.place) params.set("place", query.place)
  if (query.place && query.within && query.within !== DEFAULT_SCOPE)
    params.set("within", String(query.within))
  return params.toString()
}

/** The Explore URL for a query. */
export const exploreHref = (query: DiscoveryQuery) => {
  const search = serializeQuery(query)
  return search ? `/explore?${search}` : "/explore"
}
