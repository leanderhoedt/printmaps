import { describe, expect, it } from "vitest"

import {
  exactPlaces,
  findPlace,
  findPlaceIn,
  newPlaceSlug,
  normalize,
  NO_ANSWER,
  resolvePlace,
  type PlaceAnswer,
  type Places,
} from "../../lib/places"
import { PLACE_KEYS } from "../support/place-keys"

// Ticket 05 (FR-054.2), geo-expansion ticket 02: how a name folds, and how resolution reads the database's answer for
// an input. What the database answers (names, aliases, postal codes, prefixes, ambiguity) is tested against it in
// tests/integration/place-lookup.test.ts.
const answering = (answers: Record<string, Partial<PlaceAnswer>>): Places => ({
  answer: (input) => ({ ...NO_ANSWER, ...answers[input] }),
  exact: (input) => ({ ...NO_ANSWER, ...answers[input], prefix: [] }),
  inCountry: () => NO_ANSWER,
  place: () => undefined,
})

describe("normalize", () => {
  it("folds names as the shared table says (the database's place_key folds them alike)", () => {
    for (const [name, key] of PLACE_KEYS) expect(normalize(name), name).toBe(key)
  })
})

describe("place resolution over an answer", () => {
  const places = answering({
    Gent: { exact: ["ghent"] },
    Bergen: { exact: ["bergen-nh", "mons"] },
    sint: { prefix: ["sint-niklaas"] },
    "bergen-nh": { slug: true },
  })

  it("matches the one place an input names exactly", () => {
    expect(resolvePlace("Gent", places)).toEqual({ place: "ghent", suggestions: [] })
    expect(findPlace("Gent", places)).toEqual({ place: "ghent", suggestions: [] })
    expect(exactPlaces("Gent", places)).toEqual(["ghent"])
  })

  it("never picks one of several places with the same name: it suggests them all", () => {
    expect(resolvePlace("Bergen", places)).toEqual({ suggestions: ["bergen-nh", "mons"] })
    expect(exactPlaces("Bergen", places)).toEqual(["bergen-nh", "mons"])
  })

  it("suggests places by the start of a name, and never matches on a prefix", () => {
    expect(resolvePlace("sint", places)).toEqual({ suggestions: ["sint-niklaas"] })
    expect(exactPlaces("sint", places)).toEqual([])
    expect(resolvePlace("x", places)).toEqual({ suggestions: [] })
  })

  it("takes a slug as itself in findPlace and exactPlaces, not in resolvePlace", () => {
    expect(findPlace("bergen-nh", places)).toEqual({ place: "bergen-nh", suggestions: [] })
    expect(exactPlaces("bergen-nh", places)).toEqual(["bergen-nh"])
    expect(resolvePlace("bergen-nh", places)).toEqual({ suggestions: [] })
  })
})

// Geo-expansion ticket 08: a country the user named (a nomination's choice, an import row) restricts the reading.
describe("place resolution in a named country", () => {
  const inNl: Places = {
    answer: (input) => ({ ...NO_ANSWER, prefix: input === "Rot" ? ["gent-rot", "rotterdam"] : [] }),
    exact: () => NO_ANSWER,
    inCountry: (input) => ({
      ...NO_ANSWER,
      slug: input === "bergen-nh",
      exact: input === "Bergen" ? ["bergen-nh"] : input === "Twice" ? ["a", "b"] : [],
    }),
    place: (slug) => ({
      id: slug,
      slug,
      country: slug === "gent-rot" ? "BE" : "NL",
      name_en: slug,
      region: null,
      country_name: slug,
    }),
  }
  it("matches the one place of that country, or its slug", () => {
    expect(findPlaceIn("Bergen", inNl, "NL")).toEqual({ place: "bergen-nh", suggestions: [] })
    expect(findPlaceIn("bergen-nh", inNl, "NL")).toEqual({ place: "bergen-nh", suggestions: [] })
  })
  it("never picks one of several, and suggests by the start of a name only in that country", () => {
    expect(findPlaceIn("Twice", inNl, "NL")).toEqual({ suggestions: ["a", "b"] })
    expect(findPlaceIn("Rot", inNl, "NL")).toEqual({ suggestions: ["rotterdam"] })
    expect(findPlaceIn("Nowhere", inNl, "NL")).toEqual({ suggestions: [] })
  })
})

// Geo-expansion ticket 03 (ADR-0012 §5): a new place's slug is its name, then name-region-country, then name and the
// source's id; slugs stay global and never change.
describe("a new place's slug", () => {
  const paris = { name: "Paris", region: "Texas", country: "US", sourceRef: "4717560" }
  it("is the name while it is free", () => {
    expect(newPlaceSlug(paris, () => false)).toBe("paris")
    expect(newPlaceSlug({ ...paris, name: "Sint-Niklaas", region: null }, () => false)).toBe(
      "sint-niklaas",
    )
  })
  it("adds the region and country when the name is taken", () => {
    expect(newPlaceSlug(paris, (s) => s === "paris")).toBe("paris-texas-us")
    expect(newPlaceSlug({ ...paris, region: null }, (s) => s === "paris")).toBe("paris-us")
    expect(
      newPlaceSlug({ ...paris, region: "Île-de-France", country: "FR" }, (s) => s === "paris"),
    ).toBe("paris-ile-de-france-fr")
  })
  it("adds the source's id when the qualified name is taken too, and refuses when that is taken as well", () => {
    expect(newPlaceSlug(paris, (s) => s === "paris" || s === "paris-texas-us")).toBe(
      "paris-4717560",
    )
    expect(() => newPlaceSlug(paris, () => true)).toThrow(/No free slug for Paris/)
  })
})
