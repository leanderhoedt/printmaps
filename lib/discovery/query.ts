import { TRADE } from "@/lib/client-types"
import { exactPlaces, findPlace, normalize, NO_PLACES, type Places } from "@/lib/places"

// The Explore query as a URL (ticket 08, FR-008, TEST-SEAMS S1), with its filters (13) and pages (15). Every search
// surface parses and serialises through here, so a link reproduces its results; /api/shops reads the same search
// strictly in api-query.ts. No dependencies: client components use it too. Text (12) is `q`.

/**
 * Distance units (geo-expansion ticket 12; ADR-0012 §8, D-084 §8): miles in the countries whose `distance_unit` says so
 * (US, GB, PR, VI), km elsewhere. Display and the selected radius only: storage, ranking and /api/shops stay in km.
 */
export type Unit = "km" | "mi"
const KM_PER_MI = 1.609344

/**
 * How far a place search reaches (ticket 89, D-045): the place's own shops plus those within this far of its centre by
 * ranking distance, widening step by step to everywhere, in the steps of the search's unit. The first step is the
 * default and stays out of the link.
 */
export const SCOPES = [15, 30, 60, "all"] as const
export const MILE_SCOPES = [10, 20, 40, "all"] as const
export type Scope = (typeof SCOPES)[number] | (typeof MILE_SCOPES)[number]
export const DEFAULT_SCOPE = 15 satisfies Scope
export const scopesFor = (unit: Unit = "km"): readonly Scope[] =>
  unit === "mi" ? MILE_SCOPES : SCOPES

/** The largest radius /api/shops takes, in km. */
export const MAX_RADIUS_KM = 60

/**
 * A step as the search asks the database for it, in km; null for everywhere.
 * ponytail: in_scope compares whole km, so a mile step is rounded down (10 mi asks 16 km), never reaching farther than
 * it says; a shop in the last few hundred metres counts as further away. Fractional km needs a migration of the search
 * functions' within_km.
 */
export const stepKm = (step: Scope, unit: Unit = "km") =>
  step === "all" ? null : unit === "mi" ? Math.floor(step * KM_PER_MI) : step

/** A distance in km, in the unit shown. */
export const inUnit = (km: number, unit: Unit) => (unit === "mi" ? km / KM_PER_MI : km)

/** A distance in km as people read it, in the unit shown: "4.7 km", "6.2 mi"; one decimal below 10, whole from 10. */
export function formatDistance(km: number, unit: Unit) {
  const value = inUnit(km, unit)
  const digits = value < 10 ? 1 : 0
  return `${new Intl.NumberFormat("en", { maximumFractionDigits: digits }).format(value)} ${unit}`
}

/**
 * The anchor rule (ADR-0012 §8): a search reads in the unit of the searched place's country, else of the country of the
 * map view's centre, else km. `miles`: the countries that read in miles.
 */
export const anchorUnit = (
  miles: ReadonlySet<string>,
  placeCountry?: string | null,
  viewCountry?: string | null,
): Unit => (miles.has(placeCountry ?? viewCountry ?? "") ? "mi" : "km")

/** The list order (ticket 15, COMPONENT-STATES §2). Relevance is the default: with text, how well the name matches
 * first (ticket 12), then the distance order. Distance needs a place. */
export const SORTS = ["relevance", "distance", "name"] as const
export type Sort = (typeof SORTS)[number]
export const PAGE_SIZE = 50 // FR-046: the most rows one page or API call returns
/** The order a sort pages through: name; the text's match tier, then distance, for relevance with text; else distance. */
export const orderOf = (sort: Sort, text?: string) =>
  sort === "name" ? "name" : sort === "relevance" && text ? "relevance" : "distance"

/** The longest text a search takes (TEST-SEAMS S1: 101 characters is a 400 on /api/shops). */
export const MAX_TEXT = 100
/** Text as the search reads it: trimmed, every run of spaces one space. */
export const collapse = (text: string) => text.trim().replace(/\s+/g, " ")
/**
 * Text a search can use (ticket 12): at most MAX_TEXT characters, with at least two letters or digits, so a run of
 * wildcards or punctuation searches nothing. The database compares it as a value, never as a pattern.
 */
export const isSearchText = (text: string) =>
  text.length <= MAX_TEXT && (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2

/**
 * Where the next page starts (ticket 15): the last row's order keys (the text's match tier in relevance order with
 * text, else none; ranking distance in metres, none without a place or in name order; normalised name; id) and how many
 * rows came before the next page, for its numbering.
 */
export type Cursor = {
  by: ReturnType<typeof orderOf>
  tier: number | null
  distanceM: number | null
  nameKey: string
  id: string
  at: number
}

/** A longitude/latitude box: west, south, east, north (SRID 4326 order). */
export type Box = [west: number, south: number, east: number, north: number]
/** The widest box a search takes: about Benelux (docs/03, /api/shops). A wider view gets a note, never a search. */
export const MAX_BOX_DEG2 = 25
const DEGREES = /^-?\d{1,3}(\.\d{1,12})?$/ // plain decimal degrees: no exponent, hex or padding

/** Whether a view is wider than a search takes (geo-expansion ticket 18). */
export const isWide = ([west, south, east, north]: Box) =>
  (east - west) * (north - south) > MAX_BOX_DEG2

/** Reads "west,south,east,north"; null for anything malformed, out of range, inverted or wider than MAX_BOX_DEG2. */
export function readBox(text: string): Box | null {
  const box = readCorners(text)
  return box && !isWide(box) ? box : null
}

/** The same, of any size. */
function readCorners(text: string): Box | null {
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
    south < north
  return valid ? [west, south, east, north] : null
}

/**
 * A live map's view as the link holds it. The flat sheet ends at the antimeridian and the poles (the world does not
 * wrap, atlas-map.tsx), so what lies past them is cut off and a view never inverts.
 */
export const mapView = ([west, south, east, north]: Box): Box =>
  outwardBox([Math.max(west, -180), Math.max(south, -90), Math.min(east, 180), Math.min(north, 90)])

/** A view's width in km, along its middle latitude (ticket 27: the near-me scope as people read it). */
export const boxWidthKm = ([west, south, east, north]: Box) =>
  (east - west) * 111.32 * Math.cos((((south + north) / 2) * Math.PI) / 180)

/** About how many km² a box covers (equirectangular at its middle latitude: close enough at city scale). */
export const boxKm2 = (box: Box) => boxWidthKm(box) * (box[3] - box[1]) * 111.2

/**
 * The same view zoomed out by `factor` about its centre, kept inside the world and MAX_BOX_DEG2, rounded outward so the
 * link never ends short of the zoom it was asked for.
 */
export function scaleBox([west, south, east, north]: Box, factor: number): Box {
  const f = Math.min(factor, Math.sqrt(MAX_BOX_DEG2 / ((east - west) * (north - south))) * 0.999)
  const [x, y] = [(west + east) / 2, (south + north) / 2]
  const [w, h] = [((east - west) / 2) * f, ((north - south) / 2) * f]
  return outwardBox([
    Math.max(x - w, -180),
    Math.max(y - h, -90),
    Math.min(x + w, 180),
    Math.min(y + h, 90),
  ])
}

/** A box rounded outward to the link's 3 decimals: it never ends short of what it was, and never closes up. */
export function outwardBox([west, south, east, north]: Box): Box {
  // The 1e-6 absorbs float noise (51.05 - 0.1 is 50.94999…), so a whole number of thousandths stays itself.
  const down = (v: number) => Math.floor(v * 1000 + 1e-6) / 1000
  const up = (v: number) => Math.ceil(v * 1000 - 1e-6) / 1000
  return [down(west), down(south), up(east), up(north)]
}

/**
 * The share of a place's land area a view must cover before its city-level listings count in it (ADR-0005 §5, D-028).
 * The database applies the same rule (search_shops, search_view_city_level).
 */
export const CITY_LEVEL_SHARE = 0.25

/** The view zoomed out about its centre until a place of `km2` counts in it again, with a 20% margin. */
export const zoomToInclude = (view: Box, km2: number) =>
  scaleBox(view, Math.sqrt((CITY_LEVEL_SHARE * 1.2 * km2) / boxKm2(view)))

/** A view as the link holds it: 3 decimals (FR-008), about 100 m. */
export const roundBox = (box: Box) => box.map((v) => Math.round(v * 1000) / 1000) as Box

/** The capability facets a visitor filters by (ticket 13, FR-007); region is the fourth filter. */
export const FACETS = ["process", "product", "finishing"] as const
export type Facet = (typeof FACETS)[number]
/**
 * One choice in a facet: an active term, or a group of terms that filters as one, OR over its members (D-035). A link
 * may also name one member of a group on its own (TEST-SEAMS S1 `process=offset_sheetfed`).
 */
export type FacetOption = {
  id: string
  label: string
  members: { id: string; label: string; aliases?: string[] }[]
}
/** A region filter value (ticket 03): a region of one country; `id` is the link's slug. */
export type RegionOption = { id: string; label: string; country: string; name: string }
/** What can be filtered by: the active taxonomy, and the gazetteer's regions, each in its country. */
export type FacetOptions = Record<Facet, FacetOption[]> & {
  region: RegionOption[]
  /** Ticket 62: "Serves the trade (as reported)" is offered (lib/discovery/facets.ts says when). */
  trade: boolean
}
export const NO_FACETS: FacetOptions = {
  process: [],
  product: [],
  finishing: [],
  region: [],
  trade: false,
}
/** Every filter key of the link: the facets, then region. */
export const FILTER_KEYS = [...FACETS, "region"] as const
export type FilterKey = (typeof FILTER_KEYS)[number]

/** Whether an option is a group (several terms, or one under another name), not a term on its own. */
export const isGroup = (o: FacetOption) => o.members.length > 1 || o.members[0]?.id !== o.id

/** The ids a link may give for a filter, in the options' order: each option, then its members when it is a group. */
export function filterIds(facets: FacetOptions, key: FilterKey): { id: string; label: string }[] {
  if (key === "region") return facets.region
  return facets[key].flatMap((o) => (isGroup(o) ? [o, ...o.members] : [o]))
}

/** One search, as the list, the map and /api/shops run it (tickets 13 and 15). */
export type Search = {
  place?: string // a gazetteer slug; without one, nothing is scoped and the order is by name
  text?: string // a shop name or alias (ticket 12): only matching shops, and relevance orders by how well
  radiusKm: number | null // how far a place search reaches; null: everywhere
  sort: Sort
  pageSize: number
  cursor?: Cursor
  bbox?: Box
  /** The view is wider than a search takes (geo-expansion ticket 18): nothing is listed, nothing asked. */
  wide?: true
  /** Term ids per facet, groups expanded; absent: not filtered. */
  terms?: Partial<Record<Facet, string[]>>
  regions?: string[] // regions as `<country>:<name>` ("BE:Flemish Region"), as listing_matches compares them
  inHouse?: boolean
  clientTypes?: string[] // client-type term ids (ticket 62): shops that report one of them
}

export type DiscoveryQuery = {
  place?: string // a gazetteer slug
  q?: string // the search box's name text: what names no place or specialty (tickets 12 and 19)
  match?: "name" // ticket 19: `q` is a shop name only, read as typed (no place or specialty taken from it)
  within?: Scope // only with a place; absent means the unit's first step
  unit?: "mi" // read from the place's country by the parser, never part of the link; absent means km
  sort?: Exclude<Sort, "relevance"> // absent means relevance
  pageSize?: number // 1 to 49; absent means PAGE_SIZE
  cursor?: Cursor // absent means the first page
  process?: string[] // facet option ids, in the options' order
  product?: string[]
  finishing?: string[]
  region?: string[] // region slugs
  inHouse?: true
  trade?: true // ticket 62: only shops that report serving the trade
  bbox?: Box // the map's view when results follow it (ticket 20)
  /** A view wider than a search takes (geo-expansion ticket 18): the map keeps it, a note stands for the results. */
  wide?: Box
  near?: true // ticket 27: the view is around the visitor's rounded position (only with a view; no coordinates)
  view?: View // phones: the Map | List switch (ticket 28); absent: the view on show before a client navigation, else map
  select?: string // the shop selected on the map (ticket 18, FR-008): a listing id
}

/** How phones show the results (ticket 28, COMPONENT-STATES §3a): the map with the sheet at half, or the list. */
export const VIEWS = ["map", "list"] as const
export type View = (typeof VIEWS)[number]

export type ParsedQuery = {
  query: DiscoveryQuery
  /** What the visitor typed when it is not one known place. */
  placeInput?: string
  /** Places the input could mean, by slug, when it is ambiguous (for text, places it could also mean). */
  suggestions: string[]
  /** Some parameters were malformed or unknown and were skipped (COPY §5 "Malformed link"). */
  dropped: boolean
  /**
   * Ticket 19: when the box's text was read as a place beside other words, or as specialties, what it was read as and
   * the plain name search for the same words (in the link's own place, if it gave one).
   */
  typed?: { read: "place" | "specialties" | "both"; query: DiscoveryQuery }
}

type SearchParams = Record<string, string | string[] | undefined>
const MULTI = new Set<string>([...FACETS, "region"]) // may repeat: one parameter per chosen value
const KNOWN = new Set([
  "place",
  "q",
  "within",
  "sort",
  "pageSize",
  "cursor",
  "inHouse",
  "trade",
  "bbox",
  "near",
  "view",
  "select",
  "match",
  ...MULTI,
])
// Campaign and click identifiers that links pick up on the way; they are not filters, so they are not reported.
const TRACKING = /^(utm_[a-z]+|fbclid|gclid|msclkid|mc_cid|mc_eid|ref)$/
export const MAX_PLACE = 80

/**
 * The search box's text (ticket 12, FR-006 precedence: place, then name text), for the page and /api/shops alike: a
 * place it names is that place; other text is a name search, with the places it could also mean. Spaces collapse.
 */
export function readText(
  input: string,
  places: Places,
): { place?: string; text?: string; suggestions: string[] } {
  const text = collapse(input)
  if (!text) return { suggestions: [] }
  const resolved = text.length <= MAX_PLACE ? findPlace(text, places) : { suggestions: [] }
  return resolved.place
    ? { place: resolved.place, suggestions: [] }
    : { text, suggestions: resolved.suggestions }
}

/** The longest run of words read as one place or specialty: "screen printing", "Sint-Martens-Latem". */
const LONGEST_NAME = 4
/** Words that only join a search's parts ("screen printing in Ghent", "riso à Gand"), normalised. */
const JOINING = new Set([
  "in",
  "at",
  "near",
  "around",
  "te",
  "bij",
  "nabij",
  "rond",
  "a",
  "en",
  "pres",
  "de",
  "dans",
])

/**
 * Ticket 19 (FR-006 AM-16, FR-037, D-035): the search box's text as a place, specialties and name text, read left to
 * right, the longest run of words first (precedence: place, then specialty, then name). A specialty is an active term's
 * or group's label, or a term's reviewed NL or FR alias (Q6): exactly, after accents and case, never fuzzily, so a
 * keyword never stands for a capability it does not name. A run that is both a place and a specialty stays name text,
 * with the place as a suggestion: never an automatic choice; so does a run several places are named, and a group's label
 * right after a word not read ("kiss cutting" while only die cutting is offered: the group never stands in for a method). The rest is name
 * text, as typed, unless it only joins the parts ("in", "à"); without any place or specialty, the places the whole text
 * could mean are suggested (ticket 12). Spaces collapse. Text over MAX_TEXT is not read (it is refused anyway).
 */
export function readSearch(input: string, places: Places, facets: FacetOptions): TextRead {
  const clean = collapse(input)
  if (clean.length > MAX_TEXT) return { text: clean, terms: {}, suggestions: [] }
  const words = clean.split(" ").filter(Boolean)
  const termNames = new Map<string, TermName>()
  for (const facet of FACETS)
    for (const option of facets[facet]) {
      for (const member of option.members)
        for (const name of [member.label, ...(member.aliases ?? [])])
          termNames.set(normalize(name), { facet, id: member.id })
      termNames.set(normalize(option.label), {
        facet,
        id: option.id,
        ...(isGroup(option) && { group: true as const }),
      })
    }
  // A place the text names wins (ADR-0012 §6: the searched place, else the country of the map view's centre): read in
  // no country first, then again in the place's country, which reads its postal codes in either order ("1000
  // Brussels", "Brussels 1000"); the second reading counts when it finds the same place. Text that names no place
  // reads its codes in the view's country.
  const read = (country: string | null) => readRuns(words, termNames, places, country)
  const anywhere = read(null)
  const own = anywhere.place && places.place(anywhere.place)?.country
  if (!own) return places.country ? read(places.country) : anywhere
  const again = read(own)
  return again.place === anywhere.place ? again : anywhere
}

type TermName = { facet: Facet; id: string; group?: true }
type TextRead = {
  place?: string
  terms: Partial<Record<Facet, string[]>>
  text?: string
  suggestions: string[]
}

/** One reading of the words, left to right: a postal code in `country`, and after a place in the place's country. */
function readRuns(
  words: string[],
  termNames: Map<string, TermName>,
  places: Places,
  country: string | null,
): TextRead {
  let place: string | undefined
  const terms: Partial<Record<Facet, string[]>> = {}
  const parts: { word?: string }[] = [] // in order: a read run (no word), or a word left over
  const suggestions: string[] = []
  for (let i = 0; i < words.length;) {
    let taken = 0
    for (let n = Math.min(LONGEST_NAME, words.length - i); n >= 1 && !taken; n--) {
      const phrase = words.slice(i, i + n).join(" ")
      const key = normalize(phrase)
      if (!key) continue
      const labelled = termNames.get(key)
      // A group's label right after a word not read ("kiss cutting" while kiss cutting is not offered) names a method
      // of the group, not the group: it stays name text, so the group never stands in for a specific method (D-062).
      const term = labelled?.group && parts.at(-1)?.word !== undefined ? undefined : labelled
      // After a place, a postal code is read in its country ("Brussels 1000", ADR-0012 §6).
      const named = exactPlaces(phrase, places, (place && places.place(place)?.country) || country)
      // The place again, by another name or its postal code ("Ghent 9000"), says nothing new.
      if (place && !term && named.length === 1 && named[0] === place) {
        taken = n
        continue
      }
      const found = place ? [] : named
      if (found.length > 1 || (term && found.length)) {
        suggestions.push(...found)
        continue
      }
      if (term) {
        const chosen = (terms[term.facet] ??= [])
        if (!chosen.includes(term.id)) chosen.push(term.id)
      } else if (found[0]) place = found[0]
      else continue
      taken = n
    }
    if (taken) {
      parts.push({})
      i += taken
    } else parts.push({ word: words[i++]! })
  }
  const read = Boolean(place) || Object.keys(terms).length > 0
  // Beside a read run, a joining word is no part of a name ("Riso in Gent" searches "Riso"); nor is a leftover of them.
  const joining = (word: string) => read && JOINING.has(normalize(word))
  const run = (k: number) => k >= 0 && k < parts.length && parts[k]!.word === undefined
  const rest = parts.flatMap(({ word }, k) =>
    word === undefined || (joining(word) && (run(k - 1) || run(k + 1))) ? [] : [word],
  )
  const text = (rest.every(joining) ? "" : rest.join(" ")) || undefined
  if (!read && text)
    suggestions.push(...findPlace(text.length <= MAX_PLACE ? text : "", places).suggestions)
  return {
    ...(place && { place }),
    terms,
    ...(text && { text }),
    suggestions: [...new Set(suggestions)],
  }
}

/** Reads a query from URL parameters. Never throws: anything it cannot use is dropped and reported. */
export function parseQuery(
  params: SearchParams,
  places: Places,
  facets: FacetOptions = NO_FACETS,
  miles: ReadonlySet<string> = new Set(), // the countries that read in miles (lib/countries.ts)
): ParsedQuery {
  const parsed: ParsedQuery = { query: {}, suggestions: [], dropped: false }
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue
    if (TRACKING.test(key)) continue
    if (!KNOWN.has(key) || (!MULTI.has(key) && Array.isArray(value) && value.length > 1))
      parsed.dropped = true
  }
  const linked = [params.place].flat()[0]?.trim()
  let raw = linked
  // Tickets 12 and 19: the search box. With a place in the link, it searches names and specialties there; with
  // `match=name`, names only, as typed.
  const input = [params.q].flat()[0] ?? ""
  const byName = params.match === "name"
  if (params.match !== undefined && (!byName || !input.trim())) parsed.dropped = true
  const typed = byName
    ? { ...readText(input, NO_PLACES), terms: {} as Partial<Record<Facet, string[]>> }
    : readSearch(input, raw ? NO_PLACES : places, facets)
  if (typed.place) raw = typed.place
  parsed.suggestions = typed.suggestions
  const specialties = Object.keys(typed.terms).length > 0
  const read = Boolean(typed.place) || specialties
  if (typed.text && isSearchText(typed.text)) parsed.query.q = typed.text
  // Beside a place or specialty a lone short word is left out, as on /api/shops; alone, unusable text is reported.
  else if (typed.text && !read) parsed.dropped = true
  // Name text read beside a place or specialty stays name text when the link is read again.
  if (parsed.query.q && (byName || read)) parsed.query.match = "name"
  if (specialties || (typed.place && parsed.query.q))
    parsed.typed = {
      read: !specialties ? "place" : typed.place ? "both" : "specialties",
      query: { q: collapse(input), match: "name" },
    }
  let unit: Unit = "km"
  if (raw && raw.length > MAX_PLACE) parsed.dropped = true
  else if (raw) {
    // A place read from the text is already a slug.
    const resolved = typed.place ? { place: typed.place, suggestions: [] } : findPlace(raw, places)
    if (resolved.place) {
      parsed.query.place = resolved.place
      unit = anchorUnit(miles, places.place(resolved.place)?.country)
      if (unit === "mi") parsed.query.unit = unit
    } else {
      parsed.placeInput = raw
      parsed.suggestions = resolved.suggestions
    }
  }
  // A scope only means something for a place search; one the page does not offer in its unit is reported.
  const scope = scopesFor(unit).find((s) => String(s) === params.within)
  if (params.within !== undefined && (!scope || !raw)) parsed.dropped = true
  if (parsed.query.place) {
    if (scope && scope !== scopesFor(unit)[0]) parsed.query.within = scope
    if (parsed.typed && linked)
      Object.assign(parsed.typed.query, {
        place: parsed.query.place,
        within: parsed.query.within,
      })
  }
  // Any well-formed id is kept: whether it is a shop on the map is decided later, the same way for every id (K-11).
  if (typeof params.select === "string" && UUID.test(params.select))
    parsed.query.select = params.select
  else if (params.select !== undefined) parsed.dropped = true
  const view = typeof params.view === "string" ? VIEWS.find((v) => v === params.view) : undefined
  if (view) parsed.query.view = view
  else if (params.view !== undefined) parsed.dropped = true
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
  // Filters: known ids only, each once, in the options' order, so equal filters give equal links.
  for (const key of FILTER_KEYS) {
    const linked = [params[key] ?? []].flat()
    const values = [...linked, ...((key !== "region" && typed.terms[key]) || [])]
    if (!values.length) continue
    const known = filterIds(facets, key)
    if (linked.some((v) => !known.some((o) => o.id === v))) parsed.dropped = true
    const chosen = known.filter((o) => values.includes(o.id)).map((o) => o.id)
    if (chosen.length) parsed.query[key] = chosen
  }
  if (params.bbox !== undefined) {
    const box = typeof params.bbox === "string" ? readCorners(params.bbox) : null
    const rounded = box && roundBox(box)
    // A box that rounding closes up (narrower than about 100 m) is no view.
    if (rounded && rounded[0] < rounded[2] && rounded[1] < rounded[3]) {
      if (isWide(box)) parsed.query.wide = rounded
      else {
        parsed.query.bbox = rounded
        places.view?.(rounded) // its centre's country is the search's (ticket 03)
      }
    } else parsed.dropped = true
  }
  if (params.inHouse !== undefined) {
    if (params.inHouse === "1") parsed.query.inHouse = true
    else parsed.dropped = true
  }
  if (params.trade !== undefined) {
    if (params.trade === "1" && facets.trade) parsed.query.trade = true
    else parsed.dropped = true
  }
  if (params.near !== undefined) {
    if (params.near === "1" && parsed.query.bbox) parsed.query.near = true
    else parsed.dropped = true
  }
  if (params.cursor !== undefined) {
    const cursor = typeof params.cursor === "string" ? decodeCursor(params.cursor) : null
    if (cursor?.by === orderOf(parsed.query.sort ?? "relevance", parsed.query.q))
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
  if (query.q) params.set("q", query.q)
  if (query.q && query.match) params.set("match", query.match)
  for (const key of FILTER_KEYS) for (const value of query[key] ?? []) params.append(key, value)
  if (query.inHouse) params.set("inHouse", "1")
  if (query.trade) params.set("trade", "1")
  const view = query.bbox ?? query.wide
  if (view) params.set("bbox", roundBox(view).join(","))
  if (query.bbox && query.near) params.set("near", "1")
  if (query.sort) params.set("sort", query.sort)
  if (query.pageSize && query.pageSize !== PAGE_SIZE) params.set("pageSize", String(query.pageSize))
  if (query.cursor) params.set("cursor", encodeCursor(query.cursor))
  if (query.view) params.set("view", query.view)
  if (query.select) params.set("select", query.select)
  return params.toString()
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
// search_shops' normalised name (fold_text, 0057): lower-case ASCII, Greek and Cyrillic letters, digits and spaces.
const NAME_KEY = /^[a-z0-9 \u03b1-\u03c9\u0430-\u052f]*$/

/** A cursor as URL-safe text (base64url of its keys, as UTF-8: a name key may be Greek or Cyrillic). */
export function encodeCursor({ by, tier, distanceM, nameKey, id, at }: Cursor): string {
  const bytes = new TextEncoder().encode(JSON.stringify([by, distanceM, nameKey, id, at, tier]))
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
}

/** Reads a cursor; anything forged, broken or out of range reads as none. Never throws. */
export function decodeCursor(text: string): Cursor | null {
  if (!text || text.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(text)) return null
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
      c.charCodeAt(0),
    )
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes))
    if (!Array.isArray(value) || value.length !== 6) return null
    const [by, distanceM, nameKey, id, at, tier] = value as unknown[]
    if (by !== "relevance" && by !== "distance" && by !== "name") return null
    // A match tier (0 to 3, migration 0022) in relevance order only.
    if (
      by === "relevance"
        ? !(Number.isInteger(tier) && (tier as number) >= 0 && (tier as number) <= 3)
        : tier !== null
    )
      return null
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
    return { by, tier: tier as number | null, distanceM, nameKey, id, at: at as number }
  } catch {
    return null
  }
}

/** The search an Explore link asks for: groups expand to their terms, region slugs to their country and name. */
export function searchFor(query: DiscoveryQuery, facets: FacetOptions = NO_FACETS): Search {
  const scope = query.within ?? scopesFor(query.unit)[0]!
  const terms: Partial<Record<Facet, string[]>> = {}
  for (const facet of FACETS) {
    // A group stands for its members; a member named on its own, for itself.
    const ids = facets[facet].flatMap((o) =>
      query[facet]?.includes(o.id)
        ? o.members.map((t) => t.id)
        : o.members.filter((t) => query[facet]?.includes(t.id)).map((t) => t.id),
    )
    if (ids.length) terms[facet] = [...new Set(ids)]
  }
  const regions = facets.region
    .filter((r) => query.region?.includes(r.id))
    .map((r) => `${r.country}:${r.name}`)
  return {
    place: query.place,
    text: query.q,
    // In a view the view is the scope: the place still anchors the distance (ticket 20).
    radiusKm: query.bbox ? null : stepKm(scope, query.unit),
    sort: query.sort ?? "relevance",
    pageSize: query.pageSize ?? PAGE_SIZE,
    cursor: query.cursor,
    bbox: query.bbox,
    ...(query.wide && { wide: true }),
    terms,
    regions: regions.length ? regions : undefined,
    inHouse: query.inHouse ?? false,
    ...(query.trade && { clientTypes: [TRADE] }),
  }
}

/** The Explore URL for a query. */
export const exploreHref = (query: DiscoveryQuery) => {
  const search = serializeQuery(query)
  return search ? `/explore?${search}` : "/explore"
}
