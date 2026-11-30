import { describe, expect, it } from "vitest"

import {
  exactPlaces,
  findPlace,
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
