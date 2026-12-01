import { describe, expect, it } from "vitest"

import type { Box } from "../../lib/discovery/query"
import { BELGIUM, holdsHome, inHome, landingFraming } from "../../lib/map/home"

// Geo-expansion ticket 18: the map reaches the world, and Belgium stays framed as approved.
const GHENT = { lng: 3.72, lat: 51.05 }
const CHICAGO = { lng: -87.63, lat: 41.88 }

describe("the landing's first framing", () => {
  it("frames the shops on a small map while all lie in the neighbourhood, Belgium once any does not", () => {
    expect(landingFraming([GHENT], false)).toBeUndefined()
    expect(landingFraming([], false)).toBeUndefined()
    expect(landingFraming([GHENT, CHICAGO], false)).toEqual(BELGIUM)
    // A wide map frames Belgium whatever the shops.
    expect(landingFraming([GHENT], true)).toEqual(BELGIUM)
    // Nor is a shop beyond the neighbourhood counted in that first view.
    expect([GHENT, CHICAGO].filter(inHome)).toEqual([GHENT])
  })
})

describe("holding the first framing to the neighbourhood's limits", () => {
  const WIDE: Box = [-2.4, 47.3, 10.4, 54.7] // inside the neighbourhood, wider than a search takes

  it("holds one within it, and none beyond it", () => {
    expect(holdsHome([3.6, 50.9, 3.8, 51.1])).toBe(true)
    expect(holdsHome(BELGIUM, BELGIUM)).toBe(true)
    expect(holdsHome([-88, 41, -87, 42])).toBe(false)
    expect(holdsHome([3.6, 50.9, 10.6, 51.1])).toBe(false)
  })

  it("never holds a linked view too wide to search: the map shows the link's view", () => {
    expect(holdsHome(WIDE, WIDE)).toBe(false)
    // Results spread as far are not a linked view: held, as before.
    expect(holdsHome(WIDE)).toBe(true)
  })
})
