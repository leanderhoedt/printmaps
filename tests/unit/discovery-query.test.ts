import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const { parseApiQuery } = await import("../../lib/discovery/api-query")

import {
  boxWidthKm,
  boxKm2,
  DEFAULT_SCOPE,
  decodeCursor,
  encodeCursor,
  exploreHref,
  isWide,
  mapView,
  MAX_TEXT,
  NO_FACETS,
  parseQuery,
  readBox,
  readSearch,
  scaleBox,
  searchFor,
  serializeQuery,
  zoomToInclude,
  type Box,
  type FacetOptions,
  type Cursor,
  type DiscoveryQuery,
} from "../../lib/discovery/query"
import { fixturePlaces, type FixturePlace } from "../support/places"

// Ticket 08 (FR-008, TEST-SEAMS S1): the Explore URL is the whole query. Parsing never throws; what it cannot use is
// dropped and reported; serialising and parsing again gives the same query.
const place = (
  slug: string,
  name_en: string,
  postal_codes: string[],
  extra: Partial<FixturePlace> = {},
) => ({
  slug,
  name_en,
  name_nl: null,
  name_fr: null,
  name_de: null,
  aliases: [],
  postal_codes,
  ...extra,
})
const DISTANCE_CURSOR: Cursor = {
  by: "distance",
  tier: null,
  distanceM: 4698.2,
  nameKey: "demo quick print 10",
  id: "d0000000-0000-4000-8000-000000000010",
  at: 50,
}
const NAME_CURSOR: Cursor = {
  by: "name",
  tier: null,
  distanceM: null,
  nameKey: "demo copy shop 07",
  id: DISTANCE_CURSOR.id,
  at: 2,
}
const TEXT_CURSOR: Cursor = { ...DISTANCE_CURSOR, by: "relevance", tier: 2 }
const GAZETTEER: FixturePlace[] = [
  place("ghent", "Ghent", ["9000"], { name_nl: "Gent", name_fr: "Gand" }),
  place("brussels", "Brussels", ["1000"], { name_nl: "Brussel", name_fr: "Bruxelles" }),
  place("bruges", "Bruges", ["8000"], { name_nl: "Brugge" }),
  place("liege", "Liège", ["4000"], { name_nl: "Luik" }),
  place("sint-niklaas", "Sint-Niklaas", ["9100"]),
]
const PLACES = fixturePlaces(GAZETTEER)

describe("parseQuery and serializeQuery", () => {
  it("round-trips every query: parse(serialize(q)) equals q", () => {
    const queries: DiscoveryQuery[] = [
      {},
      ...GAZETTEER.map((p) => ({ place: p.slug })),
      { place: "ghent", within: 30 },
      { place: "ghent", within: 60 },
      { place: "liege", within: "all" },
      { place: "ghent", sort: "name" },
      { place: "ghent", sort: "distance", pageSize: 10 },
      { sort: "name", pageSize: 2, cursor: NAME_CURSOR },
      { place: "brussels", within: 60, cursor: DISTANCE_CURSOR },
    ]
    // A seeded walk over the same space, in case a slug ever needs escaping.
    let seed = 7
    for (let i = 0; i < 25; i++) {
      seed = (seed * 48271) % 2147483647
      queries.push(seed % 3 ? { place: GAZETTEER[seed % GAZETTEER.length]!.slug } : {})
    }
    for (const q of queries) {
      const parsed = parseQuery(Object.fromEntries(new URLSearchParams(serializeQuery(q))), PLACES)
      expect(parsed.query, JSON.stringify(q)).toEqual(q)
      expect(parsed.dropped).toBe(false)
    }
  })

  it("resolves names in every language, postal codes and slugs to one place", () => {
    for (const input of ["Ghent", "gent", "Gand", " GENT ", "9000", "ghent"])
      expect(parseQuery({ place: input }, PLACES).query, input).toEqual({ place: "ghent" })
    expect(parseQuery({ place: "Luik" }, PLACES).query).toEqual({ place: "liege" })
    expect(parseQuery({ place: "sint niklaas" }, PLACES).query).toEqual({ place: "sint-niklaas" })
  })

  it("keeps an unknown or ambiguous place as the visitor's input, with suggestions", () => {
    expect(parseQuery({ place: "Nowhere" }, PLACES)).toEqual({
      query: {},
      placeInput: "Nowhere",
      suggestions: [],
      dropped: false,
    })
    const ambiguous = parseQuery({ place: "Bru" }, PLACES)
    expect(ambiguous.query).toEqual({})
    expect(ambiguous.suggestions).toEqual(["bruges", "brussels"])
  })

  it("drops malformed and unknown parameters, reports them, and never throws", () => {
    const malformed = parseQuery(
      { process: ["offset_sheetfed", "<script>"], inHouse: "maybe", bbox: "a,b", place: "ghent" },
      PLACES,
    )
    expect(malformed).toMatchObject({ query: { place: "ghent" }, dropped: true })
    expect(parseQuery({ place: ["ghent", "brussels"] }, PLACES)).toMatchObject({
      query: { place: "ghent" },
      dropped: true,
    })
    expect(parseQuery({ place: "x".repeat(81) }, PLACES)).toMatchObject({
      query: {},
      dropped: true,
    })
    expect(parseQuery({ place: "" }, PLACES)).toEqual({
      query: {},
      suggestions: [],
      dropped: false,
    })
  })

  it("ignores campaign and click identifiers without reporting them", () => {
    expect(
      parseQuery({ place: "ghent", utm_source: "reddit", fbclid: "x", gclid: "y" }, PLACES),
    ).toEqual({
      query: { place: "ghent" },
      suggestions: [],
      dropped: false,
    })
  })

  it("builds the canonical Explore link", () => {
    expect(exploreHref({})).toBe("/explore")
    expect(exploreHref({ place: "ghent" })).toBe("/explore?place=ghent")
  })
})

// Ticket 89 (D-045): a place search reaches 15 km by default and widens to 30 and 60 km, then everywhere.
describe("the place-search scope", () => {
  it("defaults to 15 km and keeps the default out of the link", () => {
    expect(DEFAULT_SCOPE).toBe(15)
    expect(parseQuery({ place: "ghent" }, PLACES).query).toEqual({ place: "ghent" })
    expect(parseQuery({ place: "ghent", within: "15" }, PLACES).query).toEqual({ place: "ghent" })
    expect(parseQuery({ place: "ghent", within: "60" }, PLACES).query).toEqual({
      place: "ghent",
      within: 60,
    })
    expect(serializeQuery({ place: "ghent", within: "all" })).toBe("place=ghent&within=all")
    expect(exploreHref({ place: "ghent", within: 15 })).toBe("/explore?place=ghent")
  })

  it("drops a radius it does not offer, or one without a place, and reports it", () => {
    for (const params of [
      { place: "ghent", within: "25" },
      { place: "ghent", within: "-1" },
      { place: "ghent", within: ["30", "60"] },
      { within: "30" },
    ]) {
      const parsed = parseQuery(params, PLACES)
      expect(parsed.query.within, JSON.stringify(params)).toBeUndefined()
      expect(parsed.dropped, JSON.stringify(params)).toBe(true)
    }
  })
})

// Ticket 15 (FR-008, FR-046, COMPONENT-STATES §2 Sort and §3 Pagination): the sort, the page size and the cursor are
// part of the link. Relevance is the default and stays out of it; distance needs a place; a cursor is opaque, URL-safe
// and only continues the order it came from.
describe("sort, page size and cursor", () => {
  it("keeps name and distance sorts, leaves relevance out of the link, and needs a place for distance", () => {
    expect(parseQuery({ place: "ghent", sort: "name" }, PLACES).query).toEqual({
      place: "ghent",
      sort: "name",
    })
    expect(parseQuery({ sort: "name" }, PLACES).query).toEqual({ sort: "name" })
    expect(parseQuery({ place: "ghent", sort: "relevance" }, PLACES)).toMatchObject({
      query: { place: "ghent" },
      dropped: false,
    })
    for (const params of [
      { sort: "distance" },
      { place: "ghent", sort: "price" },
      { sort: ["name", "name"] },
    ])
      expect(parseQuery(params, PLACES), JSON.stringify(params)).toMatchObject({
        query: {},
        dropped: true,
      })
    expect(serializeQuery({ place: "ghent", within: 30, sort: "distance" })).toBe(
      "place=ghent&within=30&sort=distance",
    )
  })

  it("takes a page size from 1 to 50 and leaves 50, the default, out of the link", () => {
    expect(parseQuery({ pageSize: "10" }, PLACES).query).toEqual({ pageSize: 10 })
    expect(parseQuery({ pageSize: "50" }, PLACES)).toMatchObject({ query: {}, dropped: false })
    for (const pageSize of ["0", "51", "10000", "1.5", "ten", "-2", " 5"])
      expect(parseQuery({ pageSize }, PLACES), pageSize).toMatchObject({ query: {}, dropped: true })
  })

  it("encodes a cursor as URL-safe text and reads back exactly what it encoded", () => {
    for (const cursor of [
      DISTANCE_CURSOR,
      NAME_CURSOR,
      TEXT_CURSOR,
      { ...DISTANCE_CURSOR, distanceM: 0.1 + 0.2 },
    ]) {
      const text = encodeCursor(cursor)
      expect(text).toMatch(/^[A-Za-z0-9_-]+$/)
      expect(decodeCursor(text)).toEqual(cursor)
    }
  })

  it("carries a Greek or Cyrillic name key, and encodes an ASCII one as before (geo ticket 07)", () => {
    for (const nameKey of ["τυπογραφειο θεσσαλονικης", "печатница пловдив", "друкарня іжак"]) {
      const text = encodeCursor({ ...NAME_CURSOR, nameKey })
      expect(text).toMatch(/^[A-Za-z0-9_-]+$/)
      expect(decodeCursor(text)?.nameKey, nameKey).toBe(nameKey)
    }
    // A link made before this change reads the same: the same text for an ASCII key.
    const before = btoa(
      JSON.stringify(["name", null, NAME_CURSOR.nameKey, NAME_CURSOR.id, NAME_CURSOR.at, null]),
    )
    expect(encodeCursor(NAME_CURSOR)).toBe(before.replace(/=+$/, ""))
  })

  it("reads a forged or broken cursor as none, and never throws", () => {
    const forge = (value: unknown) =>
      btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")
    for (const text of [
      "",
      "%%%",
      "x".repeat(600),
      forge("not an array"),
      forge(["distance", 4698, "demo", DISTANCE_CURSOR.id, 50]), // ticket 15's, without a tier
      forge(["distance", "4698", "demo", DISTANCE_CURSOR.id, 50, null]), // distance as text
      forge(["distance", -1, "demo", DISTANCE_CURSOR.id, 50, null]),
      forge(["name", null, "Demo <b>", DISTANCE_CURSOR.id, 2, null]), // not a normalised name
      encodeCursor({ ...NAME_CURSOR, nameKey: "ΤΥΠΟΓΡΑΦΕΙΟ" }), // nor a lower-case one
      forge(["name", null, "demo", DISTANCE_CURSOR.id, 2, null]) + "x".repeat(4096), // too long
      forge(["name", null, "demo", "1; drop table shops", 2, null]),
      forge(["name", null, "demo", DISTANCE_CURSOR.id, 0, null]),
      forge(["name", null, "demo", DISTANCE_CURSOR.id, 2.5, null]),
      forge(["rating", null, "demo", DISTANCE_CURSOR.id, 2, null]),
      // Ticket 12: a match tier, 0 to 3, in relevance order only.
      forge(["relevance", 4698, "demo", DISTANCE_CURSOR.id, 2, null]),
      forge(["relevance", 4698, "demo", DISTANCE_CURSOR.id, 2, 4]),
      forge(["relevance", 4698, "demo", DISTANCE_CURSOR.id, 2, 1.5]),
      forge(["relevance", 4698, "demo", DISTANCE_CURSOR.id, 2, "0"]),
      forge(["distance", 4698, "demo", DISTANCE_CURSOR.id, 2, 1]),
    ])
      expect(decodeCursor(text), text.slice(0, 40)).toBeNull()
  })

  it("keeps a cursor only for the order it came from, and reports one it drops", () => {
    const name = encodeCursor(NAME_CURSOR)
    expect(parseQuery({ sort: "name", cursor: name }, PLACES).query).toEqual({
      sort: "name",
      cursor: NAME_CURSOR,
    })
    expect(parseQuery({ place: "ghent", cursor: name }, PLACES)).toMatchObject({
      query: { place: "ghent" },
      dropped: true,
    })
    expect(parseQuery({ place: "ghent", cursor: "garbage" }, PLACES)).toMatchObject({
      query: { place: "ghent" },
      dropped: true,
    })
  })
})

// Ticket 15 (docs/03 "Search semantics / API"): /api/shops is strict where a page link is lenient. Every issue names
// its parameter once; inherited names are parameters like any other.
describe("parseApiQuery", () => {
  const api = (query: string) => parseApiQuery(new URLSearchParams(query), PLACES)
  const params = (query: string) => {
    const parsed = api(query)
    return "issues" in parsed ? parsed.issues.map((i) => i.param) : []
  }

  it("defaults like Explore: relevance, 50 a page, 15 km around a place, everywhere without one", () => {
    expect(api("place=Gent")).toEqual({
      search: {
        place: "ghent",
        text: undefined,
        radiusKm: 15,
        sort: "relevance",
        pageSize: 50,
        cursor: undefined,
        bbox: undefined,
        terms: {},
        regions: undefined,
        inHouse: false,
      },
    })
    expect(api("")).toMatchObject({ search: { place: undefined, radiusKm: null } })
    expect(
      api("place=ghent&radiusKm=all&sort=name&pageSize=2&bbox=3.65,51,3.8,51.1"),
    ).toMatchObject({
      search: { radiusKm: null, sort: "name", pageSize: 2, bbox: [3.65, 51, 3.8, 51.1] },
    })
    // With a box the box is the scope, as on Explore (ticket 20): no default radius.
    expect(api("place=ghent&bbox=3.65,51,3.8,51.1")).toMatchObject({ search: { radiusKm: null } })
    expect(api(`sort=name&cursor=${encodeCursor(NAME_CURSOR)}`)).toMatchObject({
      search: { cursor: NAME_CURSOR },
    })
  })

  it("names unknown, inherited and repeated parameters, once each", () => {
    expect(params("__proto__=x&constructor=y&toString=z&query=riso")).toEqual([
      "__proto__",
      "constructor",
      "toString",
      "query",
    ])
    const repeated = api("pageSize=5&pageSize=6")
    expect(repeated).toEqual({
      issues: [
        {
          param: "pageSize",
          message: "Give pageSize once. pageSize takes a whole number from 1 to 50.",
        },
      ],
    })
    expect(params("radiusKm=99")).toEqual(["radiusKm"]) // out of range, and without a place: one issue
  })

  it("needs a place for a radius or the distance order, and the cursor of the same order", () => {
    expect(params("radiusKm=15")).toEqual(["radiusKm"])
    expect(params("sort=distance")).toEqual(["sort"])
    expect(params(`cursor=${encodeCursor(NAME_CURSOR)}`)).toEqual(["cursor"])
    expect(params(`place=x${"y".repeat(80)}`)).toEqual(["place"])
  })

  it("answers an unknown place with nothing, and a partial one with suggestions", () => {
    expect(api("place=Nowhere")).toEqual({
      issues: [{ param: "place", message: "No place has this name or postal code." }],
    })
    expect(api("place=Bru")).toMatchObject({
      issues: [{ param: "place", suggestions: ["bruges", "brussels"] }],
    })
  })
})

// Ticket 13 (FR-007, FR-008, D-035; TEST-SEAMS S1): filters are part of the link. Only known options are kept, each once,
// in the options' order, so equal filters give equal links; a group stands for its active terms; region slugs map to
// the gazetteer's names; in-house only is inHouse=1.
describe("filters in the link", () => {
  const FACETS: FacetOptions = {
    process: [
      { id: "digital", label: "Digital", members: [{ id: "digital", label: "Digital" }] },
      {
        id: "offset",
        label: "Offset",
        members: [
          { id: "offset_sheetfed", label: "Offset (sheetfed)" },
          { id: "offset_web", label: "Offset (web)" },
        ],
      },
    ],
    product: [{ id: "posters", label: "Posters", members: [{ id: "posters", label: "Posters" }] }],
    finishing: [
      { id: "foil", label: "Foil", members: [{ id: "foil", label: "Foil" }] },
      { id: "cutting", label: "Cutting", members: [{ id: "die_cutting", label: "Die cutting" }] },
    ],
    region: [
      { id: "flemish-region", label: "Flemish Region", country: "BE", name: "Flemish Region" },
      { id: "walloon-region", label: "Walloon Region", country: "BE", name: "Walloon Region" },
    ],
    trade: false,
  }
  const parse = (params: Record<string, string | string[]>) => parseQuery(params, PLACES, FACETS)
  /** A link's parameters as Next.js passes them: a string once, an array when repeated. */
  const asSearchParams = (link: string) => {
    const params: Record<string, string | string[]> = {}
    for (const [k, v] of new URLSearchParams(link)) {
      const seen = params[k]
      params[k] = seen === undefined ? v : [seen, v].flat()
    }
    return params
  }

  it("keeps known options in the options' order, once, and round-trips", () => {
    const parsed = parse({
      place: "ghent",
      process: ["offset", "digital", "offset"],
      finishing: "cutting",
      inHouse: "1",
    })
    expect(parsed).toMatchObject({
      query: {
        place: "ghent",
        process: ["digital", "offset"],
        finishing: ["cutting"],
        inHouse: true,
      },
      dropped: false,
    })
    const link = serializeQuery(parsed.query)
    expect(link).toBe("place=ghent&process=digital&process=offset&finishing=cutting&inHouse=1")
    expect(parse(asSearchParams(link)).query).toEqual(parsed.query)
  })

  it("drops and reports an unknown option, a value of the wrong facet and a malformed in-house flag", () => {
    for (const params of [
      { process: ["digital", "<script>"] } as Record<string, string | string[]>,
      { process: "foil" }, // a finishing, not a process
      { region: "atlantis" },
      { inHouse: "maybe" },
    ]) {
      const parsed = parse(params)
      expect(parsed.dropped, JSON.stringify(params)).toBe(true)
    }
    expect(parse({ process: ["digital", "<script>"] }).query).toEqual({ process: ["digital"] })
  })

  it("accepts a member of a group on its own, as S1's malformed link has it", () => {
    const parsed = parse({
      process: ["offset_sheetfed", "<script>"],
      inHouse: "maybe",
      bbox: "a,b",
    })
    expect(parsed).toMatchObject({ query: { process: ["offset_sheetfed"] }, dropped: true })
    expect(searchFor(parsed.query, FACETS).terms).toEqual({ process: ["offset_sheetfed"] })
    // Canonical order: each option, then its members.
    expect(parse({ process: ["offset_web", "offset", "digital"] }).query.process).toEqual([
      "digital",
      "offset",
      "offset_web",
    ])
  })

  it("without facet options, a filter is an unknown parameter (pages that do not filter)", () => {
    expect(parseQuery({ process: "digital" }, PLACES)).toMatchObject({ query: {}, dropped: true })
  })

  it("expands a group to its terms and a region slug to its country and name for the search", () => {
    const search = searchFor(
      { place: "ghent", process: ["offset"], region: ["flemish-region"], inHouse: true },
      FACETS,
    )
    expect(search).toMatchObject({
      terms: { process: ["offset_sheetfed", "offset_web"] },
      regions: ["BE:Flemish Region"],
      inHouse: true,
    })
    expect(searchFor({}, FACETS)).toMatchObject({ terms: {}, regions: undefined, inHouse: false })
  })

  // Ticket 62 (FR-007, COPY §5): "Serves the trade (as reported)" is trade=1, while the options offer it (the client
  // type `trade` is active and a published listing reports it); it searches that client type.
  it("keeps the trade switch as trade=1 while it is offered, round-trips it and searches the client type", () => {
    const withTrade: FacetOptions = { ...FACETS, trade: true }
    const parsed = parseQuery(
      { place: "ghent", trade: "1", process: "digital", inHouse: "1" },
      PLACES,
      withTrade,
    )
    expect(parsed).toMatchObject({
      query: { place: "ghent", process: ["digital"], inHouse: true, trade: true },
      dropped: false,
    })
    const link = serializeQuery(parsed.query)
    expect(link).toBe("place=ghent&process=digital&inHouse=1&trade=1")
    expect(parseQuery(asSearchParams(link), PLACES, withTrade).query).toEqual(parsed.query)
    expect(searchFor(parsed.query, withTrade)).toMatchObject({
      clientTypes: ["trade"],
      inHouse: true,
    })
    expect(searchFor({ place: "ghent" }, withTrade).clientTypes).toBeUndefined()
    // Not offered, or any value but 1: dropped and reported.
    expect(parse({ trade: "1" })).toMatchObject({ query: {}, dropped: true })
    expect(parseQuery({ trade: "yes" }, PLACES, withTrade)).toMatchObject({
      query: {},
      dropped: true,
    })
  })

  it("/api/shops takes trade=1 while it is offered, and is a 400 otherwise", () => {
    const withTrade: FacetOptions = { ...FACETS, trade: true }
    const api = (query: string, facets: FacetOptions) =>
      parseApiQuery(new URLSearchParams(query), PLACES, facets)
    expect(api("place=ghent&trade=1&inHouse=1", withTrade)).toMatchObject({
      search: { place: "ghent", clientTypes: ["trade"], inHouse: true },
    })
    expect(api("place=ghent", withTrade)).toMatchObject({ search: { clientTypes: undefined } })
    for (const [query, facets] of [
      ["trade=yes", withTrade],
      ["trade=1&trade=1", withTrade],
      ["trade=1", FACETS],
    ] as const)
      expect(api(query, facets), query).toMatchObject({ issues: [{ param: "trade" }] })
  })
})

// Ticket 20 (FR-008): the map's view is part of the link, at 3 decimals; in a view the view is the scope.
describe("the view in the link", () => {
  it("rounds to 3 decimals, round-trips, and makes the view the scope", () => {
    const parsed = parseQuery({ place: "ghent", bbox: "3.71234,51.04,3.74567,51.07" }, PLACES)
    expect(parsed).toMatchObject({
      query: { place: "ghent", bbox: [3.712, 51.04, 3.746, 51.07] },
      dropped: false,
    })
    expect(serializeQuery(parsed.query)).toBe("place=ghent&bbox=3.712%2C51.04%2C3.746%2C51.07")
    expect(searchFor(parsed.query)).toMatchObject({
      radiusKm: null,
      bbox: [3.712, 51.04, 3.746, 51.07],
    })
    expect(searchFor({ place: "ghent" })).toMatchObject({ radiusKm: 15 })
  })

  it("drops and reports a malformed or inverted view", () => {
    for (const bbox of ["a,b,c,d", "3.8,51,3.7,51.1", "3.7,51,3.8", "-181,0,10,10", "0,-91,1,1"])
      expect(parseQuery({ bbox }, PLACES), bbox).toMatchObject({ query: {}, dropped: true })
  })

  // Geo-expansion ticket 18: a view wider than a search takes is kept for the map, and never searched.
  it("keeps a too-wide view for the map, apart from the box a search takes", () => {
    const parsed = parseQuery({ place: "ghent", bbox: "-130,-55.12345,40,70" }, PLACES)
    expect(parsed).toMatchObject({
      query: { place: "ghent", wide: [-130, -55.123, 40, 70] },
      dropped: false,
    })
    expect(parsed.query.bbox).toBeUndefined()
    expect(searchFor(parsed.query).bbox).toBeUndefined()
    expect(serializeQuery(parsed.query)).toBe("place=ghent&bbox=-130%2C-55.123%2C40%2C70")
    expect(parseQuery({ bbox: "0,40,10,50", near: "1" }, PLACES)).toMatchObject({
      query: { wide: [0, 40, 10, 50] },
      dropped: true, // near-me means a view that lists
    })
  })

  it("never inverts a view at the antimeridian or the poles: the flat sheet ends there", () => {
    expect(mapView([-190.5, -89, -150, 20])).toEqual([-180, -89, -150, 20])
    expect(mapView([150, 60, 200, 95])).toEqual([150, 60, 180, 90])
    expect(isWide(mapView([-400, -100, 400, 100]))).toBe(true)
    // A link written across the antimeridian (west past east) is not a view: reported, as any inverted box.
    expect(parseQuery({ bbox: "170,-20,-170,-10" }, PLACES)).toMatchObject({
      query: {},
      dropped: true,
    })
    expect(isWide([0, 0, 5, 5])).toBe(false)
    expect(isWide([0, 0, 5.001, 5])).toBe(true)
  })

  it("keeps the phone's Map | List view in the link; anything else is dropped and reported (ticket 28)", () => {
    const parsed = parseQuery({ place: "ghent", view: "list" }, PLACES)
    expect(parsed).toMatchObject({ query: { place: "ghent", view: "list" }, dropped: false })
    expect(serializeQuery(parsed.query)).toBe("place=ghent&view=list")
    expect(parseQuery({ view: "grid" }, PLACES)).toMatchObject({ query: {}, dropped: true })
  })

  it("keeps a well-formed select= id in the link, whatever shop it names (ticket 18, K-11)", () => {
    const id = "d0000000-0000-4000-8000-000000000001"
    const parsed = parseQuery({ place: "ghent", select: id }, PLACES)
    expect(parsed).toMatchObject({ query: { place: "ghent", select: id }, dropped: false })
    expect(serializeQuery(parsed.query)).toBe(`place=ghent&select=${id}`)
    expect(parseQuery({ select: "D01" }, PLACES)).toMatchObject({ query: {}, dropped: true })
  })

  it("drops a view that rounding to 3 decimals closes up", () => {
    expect(parseQuery({ bbox: "3.7101,51,3.7104,51.1" }, PLACES)).toMatchObject({
      query: {},
      dropped: true,
    })
  })

  it("zooms out about the centre, rounded outward, never past the widest box a search takes", () => {
    expect(scaleBox([3.7, 51, 3.8, 51.1], 2)).toEqual([3.65, 50.95, 3.85, 51.15])
    expect(scaleBox([3.7001, 51.0001, 3.7999, 51.0999], 1)).toEqual([3.7, 51, 3.8, 51.1])
    const widest = scaleBox([4, 50, 4.1, 50.1], 1000)
    expect(readBox(widest.join(","))).toEqual(widest)
  })

  it("Zoom out reaches a quarter of the place left out (ADR-0005 §5)", () => {
    // 30 km² around Ghent's reference point; Ghent is 156 km², so the view must reach 39 km².
    const view: Box = [3.686, 51.029, 3.764, 51.079]
    expect(boxKm2(view)).toBeLessThan(39)
    expect(boxKm2(zoomToInclude(view, 156))).toBeGreaterThanOrEqual(39)
  })
})

// Ticket 12 (FR-006, FR-011, TEST-SEAMS S1): one box for places and shop names. A place it names is the place; other
// text searches names and aliases, and is part of the link; text the search cannot use is reported.
describe("text", () => {
  it("is the place when it names one, so equal searches share a link", () => {
    for (const q of ["Gand", "9000", " ghent "])
      expect(parseQuery({ q }, PLACES), q).toEqual({
        query: { place: "ghent" },
        suggestions: [],
        dropped: false,
      })
    expect(parseQuery({ q: "Gand", within: "60" }, PLACES).query).toEqual({
      place: "ghent",
      within: 60,
    })
  })

  it("searches names otherwise, with the places it could also mean, and round-trips", () => {
    expect(parseQuery({ q: "  Démo   Imprimerie " }, PLACES)).toEqual({
      query: { q: "Démo Imprimerie" },
      suggestions: [],
      dropped: false,
    })
    expect(parseQuery({ q: "Bru" }, PLACES)).toMatchObject({
      query: { q: "Bru" },
      suggestions: ["bruges", "brussels"],
    })
    // With a place, the text searches names there.
    const query: DiscoveryQuery = { place: "ghent", q: "riso", sort: "name" }
    expect(serializeQuery(query)).toBe("place=ghent&q=riso&sort=name")
    expect(
      parseQuery(Object.fromEntries(new URLSearchParams(serializeQuery(query))), PLACES).query,
    ).toEqual(query)
    expect(searchFor({ q: "riso" })).toMatchObject({ text: "riso", radiusKm: 15 })
    // D-056: the name text of a search (what the box did not read as a place or specialty, ticket 19) is never a
    // capability filter, even when it names one.
    expect(searchFor({ q: "digital" }).terms ?? {}).toEqual({})
  })

  it("drops text over 100 characters or without two letters or digits: wildcards search nothing", () => {
    expect(parseQuery({ q: "a".repeat(100) }, PLACES).query).toEqual({ q: "a".repeat(100) })
    for (const q of ["a".repeat(101), "%", "%%%%", "_", "a%", "*_*", "''"])
      expect(parseQuery({ q }, PLACES), q).toMatchObject({ query: {}, dropped: true })
    expect(parseQuery({ q: "  " }, PLACES)).toEqual({ query: {}, suggestions: [], dropped: false })
  })

  it("keeps a relevance cursor only with text, and a distance one only without", () => {
    const text = encodeCursor(TEXT_CURSOR)
    expect(parseQuery({ q: "riso", cursor: text }, PLACES).query).toEqual({
      q: "riso",
      cursor: TEXT_CURSOR,
    })
    expect(parseQuery({ cursor: text }, PLACES)).toMatchObject({ query: {}, dropped: true })
    const distance = encodeCursor(DISTANCE_CURSOR)
    expect(parseQuery({ q: "riso", cursor: distance }, PLACES)).toMatchObject({
      query: { q: "riso" },
      dropped: true,
    })
    expect(
      parseQuery({ q: "riso", sort: "name", cursor: encodeCursor(NAME_CURSOR) }, PLACES).query,
    ).toMatchObject({
      cursor: NAME_CURSOR,
    })
  })

  it("is q on /api/shops: a 400 over 100 characters or without two letters or digits", () => {
    const api = (query: string) => parseApiQuery(new URLSearchParams(query), PLACES)
    expect(api("q=riso")).toMatchObject({ search: { text: "riso", sort: "relevance" } })
    expect(
      api(`q=${encodeURIComponent("Démo Imprimerie")}&cursor=${encodeCursor(TEXT_CURSOR)}`),
    ).toMatchObject({
      search: { text: "Démo Imprimerie", cursor: TEXT_CURSOR },
    })
    for (const q of ["a".repeat(101), "%25%25", "_", "%25", ""])
      expect(api(`q=${q}`), q).toEqual({
        issues: [
          {
            param: "q",
            message:
              "q takes a shop name or alias of at most 100 characters, with at least two letters or digits.",
          },
        ],
      })
    expect(api(`cursor=${encodeCursor(TEXT_CURSOR)}`)).toMatchObject({
      issues: [{ param: "cursor" }],
    })
    // Text that names a place is the place, as in the Explore box; with a place, text is a name search there.
    expect(api("q=Gand")).toMatchObject({
      search: { place: "ghent", text: undefined, radiusKm: 15 },
    })
    expect(api("q=Gand&radiusKm=30&sort=distance")).toMatchObject({
      search: { place: "ghent", radiusKm: 30, sort: "distance" },
    })
    expect(api("place=ghent&q=Gand")).toMatchObject({ search: { place: "ghent", text: "Gand" } })
    // Spaces collapse before the length check, on the page and the API alike.
    const spaced = `${"a".repeat(50)}  ${"b".repeat(49)}`
    expect(api(`q=${encodeURIComponent(spaced)}`)).toMatchObject({
      search: { text: `${"a".repeat(50)} ${"b".repeat(49)}` },
    })
    expect(parseQuery({ q: spaced }, PLACES).query.q).toBe(`${"a".repeat(50)} ${"b".repeat(49)}`)
  })
})

// Ticket 19 (FR-006 AM-16, FR-037, TEST-SEAMS S1): one box for places, specialties and names. The specialties here are
// test options: Screen printing with a reviewed NL alias, Risograph without one, and the Cutting group.
const SPECIALTIES: FacetOptions = {
  process: [
    {
      id: "screen_print",
      label: "Screen printing",
      members: [
        { id: "screen_print", label: "Screen printing", aliases: ["zeefdruk", "sérigraphie"] },
      ],
    },
    { id: "risograph", label: "Risograph", members: [{ id: "risograph", label: "Risograph" }] },
  ],
  product: [],
  finishing: [
    {
      id: "cutting",
      label: "Cutting",
      members: [
        { id: "die_cutting", label: "Die cutting", aliases: ["stansen"] },
        { id: "digital_contour_cutting", label: "Digital contour cutting" },
        { id: "kiss_cutting", label: "Kiss cutting" },
      ],
    },
  ],
  region: [],
  trade: false,
}
const ANTWERP = place("antwerp", "Antwerp", ["2000"], { name_nl: "Antwerpen", name_fr: "Anvers" })
const MORE_GAZETTEER = [...GAZETTEER, ANTWERP]
const MORE_PLACES = fixturePlaces(MORE_GAZETTEER)

describe("readSearch (ticket 19)", () => {
  it("reads a place and a specialty in any order and language (S1)", () => {
    expect(readSearch("zeefdruk Antwerpen", MORE_PLACES, SPECIALTIES)).toEqual({
      place: "antwerp",
      terms: { process: ["screen_print"] },
      suggestions: [],
    })
    expect(readSearch("Gand   risograph", MORE_PLACES, SPECIALTIES)).toEqual({
      place: "ghent",
      terms: { process: ["risograph"] },
      suggestions: [],
    })
    // Words that only join the parts are no shop name.
    for (const input of ["SÉRIGRAPHIE à Gand", "screen printing in Antwerp", "zeefdruk te Gent"])
      expect(readSearch(input, MORE_PLACES, SPECIALTIES), input).toEqual({
        place: expect.any(String),
        terms: { process: ["screen_print"] },
        suggestions: [],
      })
    // Next to a place or specialty they go, so the name keeps its best tier; elsewhere in a name they stay.
    expect(readSearch("Riso in Gent", MORE_PLACES, SPECIALTIES)).toMatchObject({
      place: "ghent",
      text: "Riso",
    })
    expect(readSearch("Print in de Stad Gent", MORE_PLACES, SPECIALTIES)).toMatchObject({
      place: "ghent",
      text: "Print in de Stad",
    })
    // The place again, by another name or its postal code, is no name either.
    expect(readSearch("Ghent 9000", MORE_PLACES, SPECIALTIES)).toEqual({
      place: "ghent",
      terms: {},
      suggestions: [],
    })
  })

  it("reads no more than MAX_TEXT characters, so a long text costs nothing and is refused", () => {
    const long = `Gent ${"x".repeat(MAX_TEXT)}`
    expect(readSearch(long, MORE_PLACES, SPECIALTIES)).toEqual({
      terms: {},
      text: long,
      suggestions: [],
    })
    // On /api/shops more than MAX_TEXT is a 400 (S1), even when it names a place and a specialty.
    const q = `Gent zeefdruk ${"x ".repeat(45)}`
    expect(q.trim().length).toBeGreaterThan(MAX_TEXT)
    expect(parseApiQuery(new URLSearchParams({ q }), MORE_PLACES, SPECIALTIES)).toMatchObject({
      issues: [{ param: "q" }],
    })
    expect(parseQuery({ q: long }, MORE_PLACES, SPECIALTIES)).toMatchObject({
      query: {},
      dropped: true,
    })
  })

  it("suggests the places a word names when several share it, even beside a specialty", () => {
    const twins = fixturePlaces([
      ...MORE_GAZETTEER,
      place("bree", "Bree", []),
      place("bree-nl", "Bree", []),
    ])
    expect(readSearch("Bree risograph", twins, SPECIALTIES)).toEqual({
      terms: { process: ["risograph"] },
      text: "Bree",
      suggestions: ["bree", "bree-nl"],
    })
  })

  it("reads a reviewed alias as its own term: stansen is die cutting, never the group (D-062)", () => {
    expect(readSearch("stansen", MORE_PLACES, SPECIALTIES).terms).toEqual({
      finishing: ["die_cutting"],
    })
  })

  it("never lets the group stand in for a method it does not offer: kiss cutting stays a name (D-062)", () => {
    // As at launch: die cutting is the group's only active member.
    const dieOnly: FacetOptions = {
      ...SPECIALTIES,
      finishing: [
        {
          id: "cutting",
          label: "Cutting",
          members: [{ id: "die_cutting", label: "Die cutting", aliases: ["stansen"] }],
        },
      ],
    }
    for (const input of ["kiss cutting", "laser cutting", "contour cutting"])
      expect(readSearch(input, MORE_PLACES, dieOnly), input).toEqual({
        terms: {},
        text: input,
        suggestions: [],
      })
    expect(readSearch("cutting", MORE_PLACES, dieOnly).terms).toEqual({ finishing: ["cutting"] })
    expect(readSearch("Gent cutting", MORE_PLACES, dieOnly)).toMatchObject({
      place: "ghent",
      terms: { finishing: ["cutting"] },
    })
  })

  it("keeps die, contour and kiss cutting apart, and reads the group as the group", () => {
    expect(readSearch("die cutting", MORE_PLACES, SPECIALTIES).terms).toEqual({
      finishing: ["die_cutting"],
    })
    expect(readSearch("kiss cutting", MORE_PLACES, SPECIALTIES).terms).toEqual({
      finishing: ["kiss_cutting"],
    })
    expect(readSearch("cutting", MORE_PLACES, SPECIALTIES).terms).toEqual({
      finishing: ["cutting"],
    })
  })

  it("matches specialties exactly, never fuzzily or by a part of a word: the rest is name text", () => {
    for (const input of ["Demo Riso", "Screen Print", "risographs", "zeefdrukker"])
      expect(readSearch(input, MORE_PLACES, SPECIALTIES), input).toEqual({
        terms: {},
        text: input,
        suggestions: [],
      })
    // An alias that is not reviewed is not an option's alias, so it is name text.
    expect(readSearch("risografie", MORE_PLACES, SPECIALTIES)).toMatchObject({
      terms: {},
      text: "risografie",
    })
  })

  it("never chooses between a place and a specialty with the same name: it suggests the place", () => {
    const clash: FacetOptions = {
      ...SPECIALTIES,
      process: [{ id: "x", label: "Gand", members: [{ id: "x", label: "Gand" }] }],
    }
    expect(readSearch("Gand", MORE_PLACES, clash)).toEqual({
      terms: {},
      text: "Gand",
      suggestions: ["ghent"],
    })
  })

  it("is the old place-or-name reading when no specialty is named (ticket 12)", () => {
    expect(readSearch("Bru", MORE_PLACES, SPECIALTIES)).toEqual({
      terms: {},
      text: "Bru",
      suggestions: ["bruges", "brussels"],
    })
    expect(readSearch(" 9000 ", MORE_PLACES, SPECIALTIES)).toEqual({
      place: "ghent",
      terms: {},
      suggestions: [],
    })
  })

  it("becomes filters in the link, with the typed text kept for a plain name search", () => {
    const parsed = parseQuery({ q: "zeefdruk Antwerpen" }, MORE_PLACES, SPECIALTIES)
    expect(parsed).toMatchObject({
      query: { place: "antwerp", process: ["screen_print"] },
      typed: { read: "both", query: { q: "zeefdruk Antwerpen", match: "name" } },
      dropped: false,
    })
    // A place beside name words offers the name search too; a place alone does not.
    expect(parseQuery({ q: "Studio 9000" }, MORE_PLACES, SPECIALTIES)).toMatchObject({
      query: { place: "ghent", q: "Studio", match: "name" },
      typed: { read: "place", query: { q: "Studio 9000", match: "name" } },
    })
    expect(parseQuery({ q: "Gent" }, MORE_PLACES, SPECIALTIES).typed).toBeUndefined()
    expect(parseQuery({ q: "x Gent" }, MORE_PLACES, SPECIALTIES)).toMatchObject({
      query: { place: "ghent" },
      dropped: false,
    })
    expect(parseQuery({ q: "x Gent" }, MORE_PLACES, SPECIALTIES).typed).toBeUndefined()
    // The link's own place stays in the name search; a lone short word beside a specialty is left out quietly.
    expect(
      parseQuery({ place: "antwerp", q: "risograph x" }, MORE_PLACES, SPECIALTIES),
    ).toMatchObject({
      query: { place: "antwerp", process: ["risograph"] },
      typed: { read: "specialties", query: { q: "risograph x", place: "antwerp" } },
      dropped: false,
    })
    // Name text read beside a specialty stays name text when its link is read again: "kiss cutting" is not re-read.
    const kiss: FacetOptions = {
      ...NO_FACETS,
      process: [
        { id: "digital", label: "Digital", members: [{ id: "digital", label: "Digital" }] },
      ],
      finishing: [
        {
          id: "kiss_cutting",
          label: "Kiss cutting",
          members: [{ id: "kiss_cutting", label: "Kiss cutting" }],
        },
      ],
    }
    const once = parseQuery({ q: "kiss digital cutting" }, MORE_PLACES, kiss)
    expect(once.query).toEqual({ q: "kiss cutting", match: "name", process: ["digital"] })
    const again = new URLSearchParams(serializeQuery(once.query))
    expect(parseQuery(Object.fromEntries(again), MORE_PLACES, kiss).query).toEqual(once.query)
    expect(exploreHref(parsed.query)).toBe("/explore?place=antwerp&process=screen_print")
    // match=name: the text is a shop name only, as typed, and round-trips.
    const byName = parseQuery({ q: "zeefdruk Antwerpen", match: "name" }, MORE_PLACES, SPECIALTIES)
    expect(byName.query).toEqual({ q: "zeefdruk Antwerpen", match: "name" })
    expect(serializeQuery(byName.query)).toBe("q=zeefdruk+Antwerpen&match=name")
    expect(parseQuery({ match: "name" }, MORE_PLACES, SPECIALTIES).dropped).toBe(true)
    // A specialty both typed and linked appears once.
    expect(
      parseQuery({ q: "risograph", process: "risograph" }, MORE_PLACES, SPECIALTIES).query,
    ).toEqual({ process: ["risograph"] })
  })
})

// Ticket 27 (D-071): near-me is a flag on a view, never a coordinate of its own.
describe("near me", () => {
  it("keeps near=1 only with a view, round-trips it, and adds no coordinate", () => {
    const parsed = parseQuery({ bbox: "3.68,51.02,3.78,51.08", near: "1" }, PLACES)
    expect(parsed.query).toEqual({ bbox: [3.68, 51.02, 3.78, 51.08], near: true })
    expect(serializeQuery(parsed.query)).toBe("bbox=3.68%2C51.02%2C3.78%2C51.08&near=1")
    expect(parseQuery({ near: "1" }, PLACES)).toMatchObject({ query: {}, dropped: true })
    expect(parseQuery({ bbox: "3.68,51.02,3.78,51.08", near: "yes" }, PLACES).dropped).toBe(true)
  })
  it("the view's width in km, as the label says it", () => {
    expect(Math.round(boxWidthKm([3.68, 51.02, 3.78, 51.08]))).toBe(7)
  })
})
