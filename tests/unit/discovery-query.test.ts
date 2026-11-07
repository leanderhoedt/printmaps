import { describe, expect, it } from "vitest"

import {
  DEFAULT_SCOPE,
  decodeCursor,
  encodeCursor,
  exploreHref,
  parseQuery,
  serializeQuery,
  type Cursor,
  type DiscoveryQuery,
} from "../../lib/discovery/query"
import type { PlaceNames } from "../../lib/places"

// Ticket 08 (FR-008, TEST-SEAMS S1): the Explore URL is the whole query. Parsing never throws; what it cannot use is
// dropped and reported; serialising and parsing again gives the same query.
const place = (
  slug: string,
  name_en: string,
  postal_codes: string[],
  extra: Partial<PlaceNames> = {},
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
  d: 4698.2,
  n: "demo quick print 10",
  i: "d0000000-0000-4000-8000-000000000010",
  at: 50,
}
const NAME_CURSOR: Cursor = {
  by: "name",
  d: null,
  n: "demo copy shop 07",
  i: DISTANCE_CURSOR.i,
  at: 2,
}
const PLACES: PlaceNames[] = [
  place("ghent", "Ghent", ["9000"], { name_nl: "Gent", name_fr: "Gand" }),
  place("brussels", "Brussels", ["1000"], { name_nl: "Brussel", name_fr: "Bruxelles" }),
  place("bruges", "Bruges", ["8000"], { name_nl: "Brugge" }),
  place("liege", "Liège", ["4000"], { name_nl: "Luik" }),
  place("sint-niklaas", "Sint-Niklaas", ["9100"]),
]

describe("parseQuery and serializeQuery", () => {
  it("round-trips every query: parse(serialize(q)) equals q", () => {
    const queries: DiscoveryQuery[] = [
      {},
      ...PLACES.map((p) => ({ place: p.slug })),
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
      queries.push(seed % 3 ? { place: PLACES[seed % PLACES.length]!.slug } : {})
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
    for (const cursor of [DISTANCE_CURSOR, NAME_CURSOR, { ...DISTANCE_CURSOR, d: 0.1 + 0.2 }]) {
      const text = encodeCursor(cursor)
      expect(text).toMatch(/^[A-Za-z0-9_-]+$/)
      expect(decodeCursor(text)).toEqual(cursor)
    }
  })

  it("reads a forged or broken cursor as none, and never throws", () => {
    const forge = (value: unknown) =>
      btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")
    for (const text of [
      "",
      "%%%",
      "x".repeat(600),
      forge("not an array"),
      forge(["distance", "4698", "demo", DISTANCE_CURSOR.i, 50]), // distance as text
      forge(["distance", -1, "demo", DISTANCE_CURSOR.i, 50]),
      forge(["name", null, "Demo <b>", DISTANCE_CURSOR.i, 2]), // not a normalised name
      forge(["name", null, "demo", "1; drop table shops", 2]),
      forge(["name", null, "demo", DISTANCE_CURSOR.i, 0]),
      forge(["name", null, "demo", DISTANCE_CURSOR.i, 2.5]),
      forge(["rating", null, "demo", DISTANCE_CURSOR.i, 2]),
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
