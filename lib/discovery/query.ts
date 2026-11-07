import { z } from "zod"

import { findPlace, type PlaceNames } from "@/lib/places"

// The Explore query as a URL (ticket 08, FR-008, TEST-SEAMS S1), and the same search as /api/shops parameters (ticket
// 15). Every search surface parses and serialises through here, so a link reproduces its results. Text (12) and
// filters (13) add their own keys.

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
/** The order a sort pages through: name, or ranking distance for relevance and distance alike. */
export const orderOf = (sort: Sort) => (sort === "name" ? "name" : "distance")

/**
 * Where the next page starts (ticket 15): the last row's order keys (ranking distance in metres, none without a place
 * or in name order; normalised name; id) and how many rows came before the next page, for its numbering.
 */
export type Cursor = {
  by: ReturnType<typeof orderOf>
  distanceM: number | null
  nameKey: string
  id: string
  at: number
}

/** A longitude/latitude box: west, south, east, north (SRID 4326 order). */
export type Box = [west: number, south: number, east: number, north: number]

/** The capability facets a visitor filters by (ticket 13, FR-007); region is the fourth filter. */
export const FACETS = ["process", "product", "finishing"] as const
export type Facet = (typeof FACETS)[number]
/** One choice in a facet: an active term, or a group of terms that filters as one, OR over its members (D-035). */
export type FacetOption = { id: string; label: string; terms: string[] }
/** What can be filtered by: the active taxonomy, and the gazetteer's regions (`id` is a slug, `label` the name). */
export type FacetOptions = Record<Facet, FacetOption[]> & {
  region: { id: string; label: string }[]
}
export const NO_FACETS: FacetOptions = { process: [], product: [], finishing: [], region: [] }

/** One search, as the list, the map and /api/shops run it (tickets 13 and 15). */
export type Search = {
  place?: string // a gazetteer slug; without one, nothing is scoped and the order is by name
  radiusKm: number | null // how far a place search reaches; null: everywhere
  sort: Sort
  pageSize: number
  cursor?: Cursor
  bbox?: Box
  /** Term ids per facet, groups expanded; absent: not filtered. */
  terms?: Partial<Record<Facet, string[]>>
  regions?: string[] // region names, as the gazetteer holds them
  inHouse?: boolean
}

export type DiscoveryQuery = {
  place?: string // a gazetteer slug
  within?: Scope // only with a place; absent means DEFAULT_SCOPE
  sort?: Exclude<Sort, "relevance"> // absent means relevance
  pageSize?: number // 1 to 49; absent means PAGE_SIZE
  cursor?: Cursor // absent means the first page
  process?: string[] // facet option ids, in the options' order
  product?: string[]
  finishing?: string[]
  region?: string[] // region slugs
  inHouse?: true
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
const MULTI = new Set<string>([...FACETS, "region"]) // may repeat: one parameter per chosen value
const KNOWN = new Set(["place", "within", "sort", "pageSize", "cursor", "inHouse", ...MULTI])
// Campaign and click identifiers that links pick up on the way; they are not filters, so they are not reported.
const TRACKING = /^(utm_[a-z]+|fbclid|gclid|msclkid|mc_cid|mc_eid|ref)$/
export const MAX_PLACE = 80

/** Reads a query from URL parameters. Never throws: anything it cannot use is dropped and reported. */
export function parseQuery(
  params: SearchParams,
  places: PlaceNames[],
  facets: FacetOptions = NO_FACETS,
): ParsedQuery {
  const parsed: ParsedQuery = { query: {}, suggestions: [], dropped: false }
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue
    if (TRACKING.test(key)) continue
    if (!KNOWN.has(key) || (!MULTI.has(key) && Array.isArray(value) && value.length > 1))
      parsed.dropped = true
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
  // Filters: known option ids only, each once, in the options' order, so equal filters give equal links.
  for (const key of [...FACETS, "region"] as const) {
    const values = [params[key] ?? []].flat()
    if (!values.length) continue
    const options: { id: string }[] = facets[key]
    if (values.some((v) => !options.some((o) => o.id === v))) parsed.dropped = true
    const chosen = options.filter((o) => values.includes(o.id)).map((o) => o.id)
    if (chosen.length) parsed.query[key] = chosen
  }
  if (params.inHouse !== undefined) {
    if (params.inHouse === "1") parsed.query.inHouse = true
    else parsed.dropped = true
  }
  if (params.cursor !== undefined) {
    const cursor = typeof params.cursor === "string" ? decodeCursor(params.cursor) : null
    if (cursor?.by === orderOf(parsed.query.sort ?? "relevance")) parsed.query.cursor = cursor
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
  for (const key of [...FACETS, "region"] as const)
    for (const value of query[key] ?? []) params.append(key, value)
  if (query.inHouse) params.set("inHouse", "1")
  if (query.sort) params.set("sort", query.sort)
  if (query.pageSize && query.pageSize !== PAGE_SIZE) params.set("pageSize", String(query.pageSize))
  if (query.cursor) params.set("cursor", encodeCursor(query.cursor))
  return params.toString()
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const NAME_KEY = /^[a-z0-9 ]*$/ // search_shops' normalised name: lower-case ASCII letters, digits and spaces

/** A cursor as URL-safe text (base64url of its keys). */
export function encodeCursor({ by, distanceM, nameKey, id, at }: Cursor): string {
  return btoa(JSON.stringify([by, distanceM, nameKey, id, at]))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
}

/** Reads a cursor; anything forged, broken or out of range reads as none. Never throws. */
export function decodeCursor(text: string): Cursor | null {
  if (!text || text.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(text)) return null
  try {
    const value: unknown = JSON.parse(atob(text.replaceAll("-", "+").replaceAll("_", "/")))
    if (!Array.isArray(value) || value.length !== 5) return null
    const [by, distanceM, nameKey, id, at] = value as unknown[]
    if (by !== "distance" && by !== "name") return null
    if (
      distanceM !== null &&
      !(typeof distanceM === "number" && Number.isFinite(distanceM) && distanceM >= 0)
    )
      return null
    if (
      typeof nameKey !== "string" ||
      !NAME_KEY.test(nameKey) ||
      typeof id !== "string" ||
      !UUID.test(id)
    )
      return null
    if (!Number.isInteger(at) || (at as number) < 1 || (at as number) > 100_000) return null
    return { by, distanceM, nameKey, id, at: at as number }
  } catch {
    return null
  }
}

/** The search an Explore link asks for: groups expand to their terms, region slugs to the gazetteer's names. */
export function searchFor(query: DiscoveryQuery, facets: FacetOptions = NO_FACETS): Search {
  const scope = query.within ?? DEFAULT_SCOPE
  const terms: Partial<Record<Facet, string[]>> = {}
  for (const facet of FACETS) {
    const chosen = facets[facet].filter((o) => query[facet]?.includes(o.id))
    if (chosen.length) terms[facet] = chosen.flatMap((o) => o.terms)
  }
  const regions = facets.region.filter((r) => query.region?.includes(r.id)).map((r) => r.label)
  return {
    place: query.place,
    radiusKm: scope === "all" ? null : scope,
    sort: query.sort ?? "relevance",
    pageSize: query.pageSize ?? PAGE_SIZE,
    cursor: query.cursor,
    terms,
    regions: regions.length ? regions : undefined,
    inHouse: query.inHouse ?? false,
  }
}

/** The Explore URL for a query. */
export const exploreHref = (query: DiscoveryQuery) => {
  const search = serializeQuery(query)
  return search ? `/explore?${search}` : "/explore"
}

/*
 * The /api/shops parameters (ticket 15, docs/03 "Search semantics / API"): strict, unlike a page link. Anything unknown,
 * repeated or out of range is an issue that names the parameter and says what it takes, never anything of the server.
 *   place     a gazetteer slug, place name or postal code (at most MAX_PLACE characters)
 *   radiusKm  1–60, or "all"; with a place only; default DEFAULT_SCOPE, as on Explore (D-045)
 *   sort      relevance (default) · distance (needs a place) · name
 *   bbox      west,south,east,north in plain decimal degrees, longitude first; at most 25 square degrees
 *   pageSize  1–PAGE_SIZE, default PAGE_SIZE
 *   cursor    the previous answer's nextCursor, for the same sort
 */
export type ApiIssue = { param: string; message: string; suggestions?: string[] }
const MAX_RADIUS_KM = 60
const MAX_BOX_DEG2 = 25
const API_HELP: Record<string, string> = {
  place: `place takes a Belgian place name, postal code or slug of at most ${MAX_PLACE} characters.`,
  radiusKm: `radiusKm takes a whole number of kilometres from 1 to ${MAX_RADIUS_KM}, or "all", with a place.`,
  sort: 'sort takes "relevance", "distance" (with a place) or "name".',
  bbox: `bbox takes west,south,east,north in degrees, longitude first, covering at most ${MAX_BOX_DEG2} square degrees.`,
  pageSize: `pageSize takes a whole number from 1 to ${PAGE_SIZE}.`,
  cursor: "cursor takes the nextCursor of a previous answer with the same sort.",
  process:
    "process takes the id of an active process or process group; repeat it for more than one.",
  product:
    "product takes the id of an active product or product group; repeat it for more than one.",
  finishing:
    "finishing takes the id of an active finishing or finishing group; repeat it for more than one.",
  region: "region takes a region slug such as flemish-region; repeat it for more than one.",
  inHouse: 'inHouse takes "1": only shops that do the chosen work themselves.',
}
const DEGREES = /^-?\d{1,3}(\.\d{1,12})?$/ // plain decimal degrees: no exponent, hex or padding
const wholeNumber = (max: number) =>
  z
    .string()
    .regex(/^\d{1,2}$/)
    .transform(Number)
    .pipe(z.number().min(1).max(max))
const box = z.string().transform((text, ctx): Box => {
  const parts = text.split(",")
  const [west, south, east, north] = parts.map(Number) as Box
  const valid =
    parts.length === 4 &&
    parts.every((p) => DEGREES.test(p)) &&
    west >= -180 &&
    east <= 180 &&
    south >= -90 &&
    north <= 90 &&
    west < east &&
    south < north &&
    (east - west) * (north - south) <= MAX_BOX_DEG2
  if (!valid) ctx.addIssue({ code: "custom", message: "bbox" })
  return [west, south, east, north]
})
const cursor = z.string().transform((text, ctx) => {
  const decoded = decodeCursor(text)
  if (!decoded) ctx.addIssue({ code: "custom", message: "cursor" })
  return decoded!
})
const values = z.union([z.string(), z.array(z.string())]).transform((v) => [v].flat())
const API_PARAMS = z
  .strictObject({
    place: z.string().trim().min(1).max(MAX_PLACE).optional(),
    radiusKm: z.union([z.literal("all"), wholeNumber(MAX_RADIUS_KM)]).optional(),
    sort: z.enum(SORTS).default("relevance"),
    bbox: box.optional(),
    pageSize: wholeNumber(PAGE_SIZE).default(PAGE_SIZE),
    cursor: cursor.optional(),
    process: values.optional(),
    product: values.optional(),
    finishing: values.optional(),
    region: values.optional(),
    inHouse: z.literal("1").optional(),
  })
  .superRefine((p, ctx) => {
    const issue = (param: string) => ctx.addIssue({ code: "custom", path: [param], message: param })
    if (p.radiusKm !== undefined && p.place === undefined) issue("radiusKm")
    if (p.sort === "distance" && p.place === undefined) issue("sort")
    if (p.cursor && p.cursor.by !== orderOf(p.sort)) issue("cursor")
  })

/** Reads /api/shops parameters into a search, or the issues that make it a 400. */
export function parseApiQuery(
  params: URLSearchParams,
  places: PlaceNames[],
  facets: FacetOptions = NO_FACETS,
): { search: Search } | { issues: ApiIssue[] } {
  // A null prototype, so "__proto__" or "constructor" is a parameter like any other, and unknown.
  const raw: Record<string, string | string[]> = Object.create(null)
  for (const [key, value] of params) {
    const seen = raw[key]
    raw[key] = seen === undefined ? value : [seen, value].flat()
  }
  const parsed = API_PARAMS.safeParse(raw)
  if (!parsed.success) {
    const issues = parsed.error.issues.flatMap((issue): ApiIssue[] =>
      issue.code === "unrecognized_keys"
        ? issue.keys.map((key) => ({
            param: key.slice(0, 40),
            message: "This parameter is not supported.",
          }))
        : [String(issue.path[0])].map((param) => ({
            param,
            message: Array.isArray(raw[param])
              ? `Give ${param} once. ${API_HELP[param]}`
              : API_HELP[param]!,
          })),
    )
    return {
      issues: issues.filter((issue, n) => issues.findIndex((i) => i.param === issue.param) === n),
    }
  }
  const p = parsed.data
  let place: string | undefined
  if (p.place !== undefined) {
    const found = findPlace(p.place, places)
    if (!found.place)
      return {
        issues: [
          found.suggestions.length
            ? {
                param: "place",
                message: "No single place has this name; use one of the suggested slugs.",
                suggestions: found.suggestions.slice(0, 5),
              }
            : { param: "place", message: "No Belgian place has this name or postal code." },
        ],
      }
    place = found.place
  }
  // Filters (ticket 13): known option ids only, as on Explore; an unknown value is a 400 (TEST-SEAMS S1).
  const unknown = ([...FACETS, "region"] as const).filter((key) =>
    (p[key] ?? []).some((v) => !facets[key].some((o: { id: string }) => o.id === v)),
  )
  if (unknown.length)
    return { issues: unknown.map((param) => ({ param, message: API_HELP[param]! })) }
  const filters = searchFor(
    {
      process: p.process,
      product: p.product,
      finishing: p.finishing,
      region: p.region,
      inHouse: p.inHouse ? true : undefined,
    },
    facets,
  )
  return {
    search: {
      place,
      radiusKm: !place || p.radiusKm === "all" ? null : (p.radiusKm ?? DEFAULT_SCOPE),
      sort: p.sort,
      pageSize: p.pageSize,
      cursor: p.cursor,
      bbox: p.bbox,
      terms: filters.terms,
      regions: filters.regions,
      inHouse: filters.inHouse,
    },
  }
}
