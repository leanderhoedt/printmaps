import "server-only"

import { z } from "zod"

import { findPlace, labelOf, NO_PLACES, type Places } from "@/lib/places"

import {
  collapse,
  decodeCursor,
  DEFAULT_SCOPE,
  FILTER_KEYS,
  filterIds,
  isSearchText,
  MAX_PLACE,
  MAX_RADIUS_KM,
  MAX_TEXT,
  NO_FACETS,
  readSearch,
  FACETS,
  orderOf,
  MAX_BOX_DEG2,
  PAGE_SIZE,
  readBox,
  searchFor,
  SORTS,
  type Box,
  type FacetOptions,
  type Search,
} from "./query"

/*
 * The /api/shops parameters (ticket 15, docs/03 "Search semantics / API"): strict, unlike a page link. Anything unknown,
 * repeated or out of range is an issue that names the parameter and says what it takes, never anything of the server.
 *   place     a gazetteer slug, place name or postal code (at most MAX_PLACE characters)
 *   q         the Explore box's text (tickets 12 and 19): at most MAX_TEXT characters; a place it names is the place,
 *             a specialty it names is that filter, the rest a shop name or alias (at least two letters or digits)
 *   match     "name": q is a shop name only, as typed
 *   radiusKm  1–60, or "all"; with a place only; default DEFAULT_SCOPE (D-045), in km everywhere: Explore's miles
 *             (ticket 12) are display only
 *   sort      relevance (default) · distance (needs a place) · name
 *   bbox      west,south,east,north in plain decimal degrees, longitude first; at most 25 square degrees
 *   pageSize  1–PAGE_SIZE, default PAGE_SIZE
 *   cursor    the previous answer's nextCursor, for the same sort
 *   trade     "1": only shops that report serving the trade (ticket 62), while Explore offers that switch
 */
/** `suggestions`: place slugs, most populous first; `labels`: where each is ("Paris, Texas, United States"). */
export type ApiIssue = { param: string; message: string; suggestions?: string[]; labels?: string[] }
const API_HELP: Record<string, string> = {
  place: `place takes a place name, postal code or slug of at most ${MAX_PLACE} characters.`,
  q: `q takes a shop name or alias of at most ${MAX_TEXT} characters, with at least two letters or digits.`,
  match: 'match takes "name", with q: q is then a shop name only.',
  radiusKm: `radiusKm takes a whole number of kilometres from 1 to ${MAX_RADIUS_KM}, or "all", with a place.`,
  sort: 'sort takes "relevance", "distance" (with a place) or "name".',
  bbox: `bbox takes west,south,east,north in degrees, longitude first, covering at most ${MAX_BOX_DEG2} square degrees.`,
  pageSize: `pageSize takes a whole number from 1 to ${PAGE_SIZE}.`,
  cursor: "cursor takes the nextCursor of a previous answer with the same sort and q.",
  process:
    "process takes the id of an active process or process group; repeat it for more than one.",
  product:
    "product takes the id of an active product or product group; repeat it for more than one.",
  finishing:
    "finishing takes the id of an active finishing or finishing group; repeat it for more than one.",
  region: "region takes a region slug such as flemish-region; repeat it for more than one.",
  inHouse: 'inHouse takes "1": only shops that do the chosen work themselves.',
  trade:
    'trade takes "1": only shops that report serving the trade, while at least one published shop reports it.',
}
const wholeNumber = (max: number) =>
  z
    .string()
    .regex(/^\d{1,2}$/)
    .transform(Number)
    .pipe(z.number().min(1).max(max))
const box = z.string().transform((text, ctx): Box => {
  const read = readBox(text)
  if (read) return read
  ctx.addIssue({ code: "custom", message: "bbox" })
  return z.NEVER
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
    q: z.string().transform(collapse).refine(isSearchText).optional(),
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
    trade: z.literal("1").optional(),
    match: z.literal("name").optional(),
  })
  .superRefine((p, ctx) => {
    const issue = (param: string) => ctx.addIssue({ code: "custom", path: [param], message: param })
    if (p.radiusKm !== undefined && p.place === undefined) issue("radiusKm")
    if (p.sort === "distance" && p.place === undefined) issue("sort")
    if (p.cursor && p.cursor.by !== orderOf(p.sort, p.q)) issue("cursor")
    if (p.match !== undefined && p.q === undefined) issue("match")
  })

/** Reads /api/shops parameters into a search, or the issues that make it a 400. */
export function parseApiQuery(
  params: URLSearchParams,
  places: Places,
  facets: FacetOptions = NO_FACETS,
): { search: Search } | { issues: ApiIssue[] } {
  // A null prototype, so "__proto__" or "constructor" is a parameter like any other, and unknown.
  const raw: Record<string, string | string[]> = Object.create(null)
  for (const [key, value] of params) {
    const seen = raw[key]
    raw[key] = seen === undefined ? value : [seen, value].flat()
  }
  // Tickets 12 and 19: the text reads as in the Explore box (a place, specialties, name text), so `?q=Ghent` and
  // `?q=zeefdruk Antwerpen` answer like Explore; with match=name it is a shop name only.
  let textPlace: string | undefined // a place the text named: already a slug, not looked up again
  if (typeof raw.q === "string" && raw.match === undefined) {
    const read = readSearch(raw.q, raw.place === undefined ? places : NO_PLACES, facets)
    if (read.place) raw.place = textPlace = read.place
    for (const facet of FACETS)
      if (read.terms[facet]) raw[facet] = [...[raw[facet] ?? []].flat(), ...read.terms[facet]]
    // Text that named a place or a specialty keeps only usable name text beside it (a lone short word is left out, as
    // on Explore); text that named nothing stays as given, so a bad one is still a 400.
    const named = Boolean(read.place) || Object.keys(read.terms).length > 0
    if (read.text && (!named || isSearchText(read.text))) raw.q = read.text
    else if (named) delete raw.q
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
  if (p.bbox) places.view?.(p.bbox) // its centre's country is the search's (ticket 03)
  let place: string | undefined
  if (p.place !== undefined) {
    const found =
      p.place === textPlace ? { place: textPlace, suggestions: [] } : findPlace(p.place, places)
    if (!found.place) {
      const suggestions = found.suggestions.slice(0, 5)
      return {
        issues: [
          suggestions.length
            ? {
                param: "place",
                message: "No single place has this name; use one of the suggested slugs.",
                suggestions,
                labels: suggestions.map((s) => labelOf(s, places)), // one per slug, in its order
              }
            : { param: "place", message: "No place has this name or postal code." },
        ],
      }
    }
    place = found.place
  }
  // Filters (ticket 13): known option ids only, as on Explore; an unknown value is a 400 (TEST-SEAMS S1).
  const unknown = FILTER_KEYS.filter((key) =>
    (p[key] ?? []).some((v) => !filterIds(facets, key).some((o) => o.id === v)),
  )
  if (unknown.length)
    return { issues: unknown.map((param) => ({ param, message: API_HELP[param]! })) }
  if (p.trade && !facets.trade) return { issues: [{ param: "trade", message: API_HELP.trade! }] }
  const filters = searchFor(
    {
      process: p.process,
      product: p.product,
      finishing: p.finishing,
      region: p.region,
      inHouse: p.inHouse ? true : undefined,
      trade: p.trade ? true : undefined,
    },
    facets,
  )
  return {
    search: {
      place,
      text: p.q,
      // With a box the box is the scope, as on Explore (ticket 20); the place still anchors the distance.
      radiusKm: !place || p.bbox || p.radiusKm === "all" ? null : (p.radiusKm ?? DEFAULT_SCOPE),
      sort: p.sort,
      pageSize: p.pageSize,
      cursor: p.cursor,
      bbox: p.bbox,
      terms: filters.terms,
      regions: filters.regions,
      inHouse: filters.inHouse,
      clientTypes: filters.clientTypes,
    },
  }
}
