import { describe, expect, it } from "vitest"

import { byCountry, countryParam, keepCountry } from "../../lib/country-filter"

// Geo-expansion ticket 08 (ADR-0012 §10): the admin queues' country filter. A record may be in several countries (an
// import batch); counts are of what waits.
const NAMES = new Map([
  ["BE", "Belgium"],
  ["NL", "Netherlands"],
  ["LU", "Luxembourg"],
])
type Item = { id: string; in: string[]; waiting: boolean }
const ITEMS: Item[] = [
  { id: "a", in: ["NL"], waiting: true },
  { id: "b", in: ["BE"], waiting: true },
  { id: "c", in: ["BE", "NL"], waiting: false },
  { id: "d", in: [], waiting: true },
]
const filter = (requested: unknown) =>
  byCountry(
    ITEMS,
    (i) => i.in,
    NAMES,
    requested,
    (i) => i.waiting,
  )

describe("byCountry", () => {
  it("shows everything without a country, with each country's waiting count, by name", () => {
    expect(filter(undefined)).toEqual({
      selected: null,
      shown: ITEMS,
      total: 3,
      options: [
        { code: "BE", name: "Belgium", count: 1 },
        { code: "NL", name: "Netherlands", count: 1 },
      ],
    })
  })

  it("shows one country's records, and keeps every option and count", () => {
    const nl = filter("NL")
    expect(nl.selected).toBe("NL")
    expect(nl.shown.map((i) => i.id)).toEqual(["a", "c"])
    expect(nl.options).toEqual(filter(undefined).options)
  })

  it("offers a chosen country with nothing in the queue at zero", () => {
    const lu = filter("LU")
    expect(lu.shown).toEqual([])
    expect(lu.options).toContainEqual({ code: "LU", name: "Luxembourg", count: 0 })
  })

  it("ignores anything that is not a country the atlas has", () => {
    for (const requested of ["XX", "nl", ["NL"], ""])
      expect(filter(requested).selected, String(requested)).toBeNull()
  })
})

describe("keeping the filter", () => {
  it("reads a two-letter code, and anything else as none", () => {
    expect(countryParam.parse("NL")).toBe("NL")
    for (const value of ["nl", "NLD", "", ["NL"], null, undefined, "N&x=1"])
      expect(countryParam.parse(value), String(value)).toBeUndefined()
  })

  it("adds the code to a link or a redirect, with or without a query", () => {
    expect(keepCountry("/admin/claims", "NL")).toBe("/admin/claims?country=NL")
    expect(keepCountry("/admin/claims/x?done=approved", "NL")).toBe(
      "/admin/claims/x?done=approved&country=NL",
    )
    expect(keepCountry("/admin/claims", null)).toBe("/admin/claims")
    expect(keepCountry("/admin/claims", "https://evil.example")).toBe("/admin/claims")
  })
})
