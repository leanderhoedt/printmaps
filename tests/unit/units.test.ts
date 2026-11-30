import { describe, expect, it } from "vitest"

import {
  anchorUnit,
  exploreHref,
  formatDistance,
  NO_FACETS,
  parseQuery,
  searchFor,
} from "../../lib/discovery/query"
import { addressLine } from "../../lib/places"
import { fixturePlaces, type FixturePlace } from "../support/places"

// Geo-expansion ticket 12 (ADR-0012 §6, §8; D-084 §6, §8): miles for the countries the rules say (US, GB, PR, VI), km
// elsewhere; display and the selected radius only, so the query stays in km. The address line follows the country.
const MILES = new Set(["US", "GB", "PR", "VI"])
const place = (slug: string, name_en: string, country: string): FixturePlace => ({
  slug,
  name_en,
  name_nl: null,
  name_fr: null,
  name_de: null,
  aliases: [],
  postal_codes: [],
  country,
})
const PLACES = fixturePlaces([
  place("ghent", "Ghent", "BE"),
  place("portland-oregon-us", "Portland", "US"),
  place("toronto", "Toronto", "CA"),
])
const parse = (params: Record<string, string>) => parseQuery(params, PLACES, NO_FACETS, MILES)
const radius = (params: Record<string, string>) => searchFor(parse(params).query).radiusKm

describe("the anchor rule", () => {
  it("takes the searched place's country, else the view centre's, else km", () => {
    expect(anchorUnit(MILES, "US")).toBe("mi")
    expect(anchorUnit(MILES, "BE", "US")).toBe("km") // the place wins over the view
    expect(anchorUnit(MILES, "US", "BE")).toBe("mi")
    expect(anchorUnit(MILES, undefined, "GB")).toBe("mi")
    expect(anchorUnit(MILES, undefined, "BE")).toBe("km") // a view centred on Belgium that shows France too
    expect(anchorUnit(MILES, undefined, null)).toBe("km") // no country, or several, holds the centre
    expect(anchorUnit(MILES, "CA")).toBe("km")
  })
})

describe("the scope steps of a search", () => {
  it("are 10, 20 and 40 mi in a miles country, asked in whole km, never more than they say", () => {
    expect(parse({ place: "portland-oregon-us" }).query).toEqual({
      place: "portland-oregon-us",
      unit: "mi",
    })
    expect(radius({ place: "portland-oregon-us" })).toBe(16) // 10 mi is 16.09 km
    expect(radius({ place: "portland-oregon-us", within: "20" })).toBe(32) // 32.19
    expect(radius({ place: "portland-oregon-us", within: "40" })).toBe(64) // 64.37
    expect(radius({ place: "portland-oregon-us", within: "all" })).toBeNull()
  })

  it("stay 15, 30 and 60 km elsewhere, Canada included", () => {
    expect(parse({ place: "ghent" }).query).toEqual({ place: "ghent" })
    expect(radius({ place: "ghent" })).toBe(15)
    expect(radius({ place: "toronto" })).toBe(15)
    expect(radius({ place: "toronto", within: "60" })).toBe(60)
  })

  it("belong to their unit: the other unit's step is reported and skipped", () => {
    for (const params of [
      { place: "portland-oregon-us", within: "30" },
      { place: "ghent", within: "20" },
    ]) {
      const parsed = parse(params)
      expect(parsed.query.within, params.place).toBeUndefined()
      expect(parsed.dropped, params.place).toBe(true)
    }
  })

  it("keep the default step out of the link, and never put the unit in it", () => {
    expect(exploreHref(parse({ place: "portland-oregon-us", within: "10" }).query)).toBe(
      "/explore?place=portland-oregon-us",
    )
    expect(exploreHref(parse({ place: "portland-oregon-us", within: "40" }).query)).toBe(
      "/explore?place=portland-oregon-us&within=40",
    )
  })
})

describe("a distance as people read it", () => {
  it("rounds miles as km: one decimal below 10, whole from 10, in the unit shown", () => {
    expect(formatDistance(4.698, "km")).toBe("4.7 km")
    expect(formatDistance(10.4, "km")).toBe("10 km")
    expect(formatDistance(9.978, "mi")).toBe("6.2 mi") // 9.978 km / 1.609344
    expect(formatDistance(16.5, "mi")).toBe("10 mi") // 10.25 mi
    expect(formatDistance(16, "mi")).toBe("9.9 mi") // 9.94 mi: below 10 although 16 km is not
    expect(formatDistance(2000, "km")).toBe("2,000 km")
  })
})

describe("the address line", () => {
  const BENELUX = "{place}, {postal} · {country}"
  const REGIONAL = "{place}, {region} {postal} · {country}"
  const portland = {
    place: "Portland",
    region: "Oregon",
    postal: "97201",
    country: "United States",
  }

  it("names the region where the country writes it", () => {
    expect(addressLine(REGIONAL, portland)).toBe("Portland, Oregon 97201 · United States")
    expect(addressLine(REGIONAL, { ...portland, postal: null })).toBe(
      "Portland, Oregon · United States",
    )
    expect(addressLine(REGIONAL, { ...portland, region: null })).toBe(
      "Portland, 97201 · United States",
    )
    expect(addressLine(REGIONAL, { ...portland, region: null, postal: null })).toBe(
      "Portland, United States",
    )
  })

  it("reads as before in BE, NL and LU, whatever region the gazetteer has", () => {
    const ghent = { place: "Ghent", region: "Flemish Region", postal: "9000", country: "Belgium" }
    expect(addressLine(BENELUX, ghent)).toBe("Ghent, 9000 · Belgium")
    expect(addressLine(BENELUX, { ...ghent, postal: null })).toBe("Ghent, Belgium")
    expect(addressLine(BENELUX, { ...ghent, place: "{postal}", postal: null })).toBe(
      "{postal}, Belgium",
    ) // a value is never read as a placeholder
  })
})
