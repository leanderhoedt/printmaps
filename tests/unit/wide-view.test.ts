import { describe, expect, it, vi } from "vitest"

import { searchFor } from "../../lib/discovery/query"

// Geo-expansion ticket 18: a view wider than a search takes lists nothing, and the database is never asked, whatever
// else the link says (a place, a text, filters). /api/shops refuses such a box outright (tests/e2e/api.spec.ts).
vi.mock("server-only", () => ({}))
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }))
const publicDb = vi.fn(() => {
  throw new Error("asked the database")
})
vi.mock("../../lib/db/pool", () => ({ publicDb }))
const { searchShops, viewCityLevel } = await import("../../lib/discovery/search")

describe("a view too wide to search", () => {
  it("asks the database for nothing", async () => {
    const search = searchFor({ place: "ghent", q: "riso", wide: [-180, -60, 180, 75] })
    expect(search).toMatchObject({ wide: true })
    expect(search.bbox).toBeUndefined()
    expect(await searchShops(search)).toEqual({
      shops: [],
      total: 0,
      from: 1,
      next: null,
      demo: false,
    })
    expect(await viewCityLevel(search)).toEqual([])
    expect(publicDb).not.toHaveBeenCalled()
  })
})
