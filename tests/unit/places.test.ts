import { describe, expect, it } from "vitest"

import { normalize, resolvePlace, type PlaceNames } from "../../lib/places"

// Ticket 05 (FR-054.2): ambiguity and normalisation, on a small inline gazetteer. The fixture table test against the
// seeded gazetteer is in tests/integration/gazetteer.test.ts. "Bergen" is real: the Dutch name of Mons (BE) and a
// municipality name in the Netherlands.
const place = (slug: string, names: Partial<PlaceNames>): PlaceNames => ({
  slug,
  name_en: slug,
  name_nl: null,
  name_fr: null,
  name_de: null,
  aliases: [],
  postal_codes: [],
  ...names,
})
const GAZETTEER = [
  place("mons", { name_en: "Mons", name_fr: "Mons", aliases: ["Bergen"], postal_codes: ["7000"] }),
  place("bergen-nh", { name_en: "Bergen", name_nl: "Bergen", postal_codes: ["1861"] }),
  place("sint-niklaas", {
    name_en: "Sint-Niklaas",
    name_nl: "Sint-Niklaas",
    postal_codes: ["9100"],
  }),
  place("liege", { name_en: "Liège", name_fr: "Liège", aliases: ["Luik"], postal_codes: ["4000"] }),
  place("rotterdam", { name_en: "Rotterdam", name_nl: "Rotterdam", postal_codes: ["3011"] }),
]

describe("place resolution", () => {
  it("ignores case, accents and punctuation", () => {
    expect(normalize("  Liège ")).toBe("liege")
    expect(normalize("Sint-Niklaas")).toBe("sint niklaas")
    expect(resolvePlace("LIEGE", GAZETTEER).place).toBe("liege")
    expect(resolvePlace("sint niklaas", GAZETTEER).place).toBe("sint-niklaas")
  })

  it("matches postal codes, NL codes by their digits", () => {
    expect(resolvePlace("7000", GAZETTEER).place).toBe("mons")
    expect(resolvePlace("3011 AB", GAZETTEER).place).toBe("rotterdam")
    expect(resolvePlace("9999", GAZETTEER)).toEqual({ suggestions: [] })
  })

  it("never picks one of several places with the same name: it suggests them all", () => {
    expect(resolvePlace("Bergen", GAZETTEER)).toEqual({ suggestions: ["bergen-nh", "mons"] })
  })

  it("suggests places whose names start with the input, and never matches on a prefix", () => {
    expect(resolvePlace("sint", GAZETTEER)).toEqual({ suggestions: ["sint-niklaas"] })
    expect(resolvePlace("lu", GAZETTEER)).toEqual({ suggestions: ["liege"] })
    expect(resolvePlace("x", GAZETTEER)).toEqual({ suggestions: [] })
    expect(resolvePlace("", GAZETTEER)).toEqual({ suggestions: [] })
  })
})
