import { resolvePlace, type PlaceNames } from "@/lib/places"

// The Explore query as a URL (ticket 08, FR-008, TEST-SEAMS S1). Every search surface parses and serialises through
// here, so a link reproduces its results. Text (12) and filters (13) add their own keys.

/**
 * How far a place search reaches (ticket 89, D-045): the place's own shops plus those within this many km of its
 * centre by ranking distance, widening step by step to everywhere. The default stays out of the link.
 */
export const SCOPES = [15, 30, 60, "all"] as const
export type Scope = (typeof SCOPES)[number]
export const DEFAULT_SCOPE = 15 satisfies Scope

/** The list order (ticket 15, COMPONENT-STATES §2). Relevance is the default; until text search (12) adds its tier it
 * is the distance order. Distance needs a place. */
export const SORTS = ["relevance", "distance", "name"] as const
export type Sort = (typeof SORTS)[number]
export const PAGE_SIZE = 50 // FR-046: the most rows one page or API call returns

/**
 * Where the next page starts (ticket 15): the last shown row's order keys, ranking distance in metres (none without a
 * place), normalised name and id, plus how many rows came before the next page. The order it continues is `by`: name,
 * or distance for relevance and distance alike.
 */
export type Cursor = { by: "distance" | "name"; d: number | null; n: string; i: string; at: number }

/** A longitude/latitude box: west, south, east, north (SRID 4326 order). */
export type Box = [west: number, south: number, east: number, north: number]

/** One search, as the list, the map and /api/shops run it (ticket 15). */
export type Search = {
  place?: string // a gazetteer slug; without one, nothing is scoped and the order is by name
  km: number | null // how far a place search reaches; null: everywhere
  sort: Sort
  pageSize: number
  cursor?: Cursor
  bbox?: Box
}

export type DiscoveryQuery = {
  place?: string // a gazetteer slug
  within?: Scope // only with a place; absent means DEFAULT_SCOPE
  sort?: Exclude<Sort, "relevance"> // absent means relevance
  pageSize?: number // 1 to 49; absent means PAGE_SIZE
  cursor?: Cursor // absent means the first page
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
const KNOWN = new Set(["place", "within", "sort", "pageSize", "cursor"])
// Campaign and click identifiers that links pick up on the way; they are not filters, so they are not reported.
const TRACKING = /^(utm_[a-z]+|fbclid|gclid|msclkid|mc_cid|mc_eid|ref)$/
const MAX_PLACE = 80

/** A place by its slug, or by a name in any language or a postal code; suggestions when the input is ambiguous. */
export function findPlace(
  input: string,
  places: PlaceNames[],
): { place?: string; suggestions: string[] } {
  return places.some((p) => p.slug === input)
    ? { place: input, suggestions: [] }
    : resolvePlace(input, places)
}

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
  if (raw && raw.length > MAX_PLACE) parsed.dropped = true
  else if (raw) {
    const resolved = findPlace(raw, places)
    if (resolved.place) {
      parsed.query.place = resolved.place
      if (scope && scope !== DEFAULT_SCOPE) parsed.query.within = scope
    } else {
      parsed.placeInput = raw
      parsed.suggestions = resolved.suggestions
    }
  }
  const sort = typeof params.sort === "string" ? SORTS.find((s) => s === params.sort) : undefined
  if (params.sort !== undefined && (!sort || (sort === "distance" && !parsed.query.place)))
    parsed.dropped = true
  else if (sort && sort !== "relevance") parsed.query.sort = sort
  if (params.pageSize !== undefined) {
    const size =
      typeof params.pageSize === "string" && /^\d{1,2}$/.test(params.pageSize)
        ? Number(params.pageSize)
        : 0
    if (size < 1 || size > PAGE_SIZE) parsed.dropped = true
    else if (size !== PAGE_SIZE) parsed.query.pageSize = size
  }
  if (params.cursor !== undefined) {
    const cursor = typeof params.cursor === "string" ? decodeCursor(params.cursor) : null
    if (cursor?.by === (parsed.query.sort === "name" ? "name" : "distance"))
      parsed.query.cursor = cursor
    else parsed.dropped = true
  }
  return parsed
}

/** The URL query string for a query: known keys only, in a fixed order, so equal queries give equal links. */
export function serializeQuery(query: DiscoveryQuery): string {
  const params = new URLSearchParams()
  if (query.place) params.set("place", query.place)
  if (query.place && query.within && query.within !== DEFAULT_SCOPE)
    params.set("within", String(query.within))
  if (query.sort) params.set("sort", query.sort)
  if (query.pageSize && query.pageSize !== PAGE_SIZE) params.set("pageSize", String(query.pageSize))
  if (query.cursor) params.set("cursor", encodeCursor(query.cursor))
  return params.toString()
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const NAME_KEY = /^[a-z0-9 ]{0,200}$/ // search_shops' normalised name: lower-case ASCII letters, digits and spaces

/** A cursor as URL-safe text (base64url of its keys). */
export function encodeCursor({ by, d, n, i, at }: Cursor): string {
  return btoa(JSON.stringify([by, d, n, i, at]))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
}

/** Reads a cursor; anything forged, broken or out of range reads as none. Never throws. */
export function decodeCursor(text: string): Cursor | null {
  if (!text || text.length > 400 || !/^[A-Za-z0-9_-]+$/.test(text)) return null
  try {
    const value: unknown = JSON.parse(atob(text.replaceAll("-", "+").replaceAll("_", "/")))
    if (!Array.isArray(value) || value.length !== 5) return null
    const [by, d, n, i, at] = value as unknown[]
    if (by !== "distance" && by !== "name") return null
    if (d !== null && !(typeof d === "number" && Number.isFinite(d) && d >= 0)) return null
    if (typeof n !== "string" || !NAME_KEY.test(n) || typeof i !== "string" || !UUID.test(i))
      return null
    if (!Number.isInteger(at) || (at as number) < 1 || (at as number) > 100_000) return null
    return { by, d, n, i, at: at as number }
  } catch {
    return null
  }
}

/** The search an Explore link asks for. */
export function searchFor(query: DiscoveryQuery): Search {
  const scope = query.within ?? DEFAULT_SCOPE
  return {
    place: query.place,
    km: scope === "all" ? null : scope,
    sort: query.sort ?? "relevance",
    pageSize: query.pageSize ?? PAGE_SIZE,
    cursor: query.cursor,
  }
}

/** The Explore URL for a query. */
export const exploreHref = (query: DiscoveryQuery) => {
  const search = serializeQuery(query)
  return search ? `/explore?${search}` : "/explore"
}
