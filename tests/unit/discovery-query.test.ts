import { describe, expect, it } from "vitest"

import {
  DEFAULT_SCOPE,
  exploreHref,
  parseQuery,
  serializeQuery,
  widerScope,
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
  it("defaults to 15 km, widens step by step, and keeps the default out of the link", () => {
    expect(DEFAULT_SCOPE).toBe(15)
    expect([15, 30, 60, "all"].map((s) => widerScope(s as never))).toEqual([30, 60, "all", null])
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
