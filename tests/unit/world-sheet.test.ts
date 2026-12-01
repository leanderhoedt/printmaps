import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// Geo-expansion ticket 18: the world sheet under the neighbourhood's layers (public/map/world*.geojson, built by
// docs/brand/validation/landing/data/build-geo.py --world from Natural Earth). A rebuild at another scale passes the same.
type Position = [number, number]
type Feature = {
  properties: { cc?: string }
  geometry: { type: string; coordinates: Position[][][] }
}
const read = <T>(name: string) =>
  (
    JSON.parse(
      readFileSync(new URL(`../../public/map/${name}.geojson`, import.meta.url), "utf8"),
    ) as {
      features: T[]
    }
  ).features
const land = read<Feature>("world")

function inRing([x, y]: Position, ring: Position[]) {
  let inside = false
  for (let i = 1; i < ring.length; i++) {
    const [[x1, y1], [x2, y2]] = [ring[i - 1]!, ring[i]!]
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside
  }
  return inside
}
/** The codes of the countries whose land holds a point. */
const at = (point: Position) =>
  land
    .filter((f) =>
      f.geometry.coordinates.some(
        ([outer, ...holes]) => inRing(point, outer!) && !holes.some((h) => inRing(point, h)),
      ),
    )
    .map((f) => f.properties.cc)

describe("the world sheet", () => {
  it.each([
    // Inland of the waterfront: the 1:50m coast is generalised by 0.02 degrees (build-geo.py), about 2 km.
    ["Honolulu", [-157.85, 21.34], "US"],
    ["Anchorage", [-149.9, 61.22], "US"],
    ["Chicago", [-87.63, 41.88], "US"],
    ["Ushuaia", [-68.3, -54.8], "AR"],
    ["Buenos Aires", [-58.45, -34.65], "AR"],
    ["Helsinki", [24.94, 60.17], "FI"],
  ] as const)("draws %s on its country's land", (_, point, code) => {
    expect(at([...point])).toEqual([code])
  })

  it("leaves the Belgian neighbourhood's countries there to the finer sheet, and keeps the others", () => {
    expect(at([3.72, 51.05])).toEqual([]) // Ghent
    expect(at([2.35, 48.86])).toEqual([]) // Paris, inside the finer sheet
    expect(at([8.54, 47.37])).toEqual(["CH"]) // Zurich: the finer sheet has no Switzerland
    expect(at([2.35, 45.0])).toEqual(["FR"]) // France south of it
  })

  it("holds longitude and latitude within the flat sheet, and a label for every code", () => {
    const points = land.flatMap((f) => f.geometry.coordinates.flat(2))
    expect(points.every(([x, y]) => Math.abs(x) <= 180 && Math.abs(y) <= 90)).toBe(true)
    const codes = new Set(land.flatMap((f) => f.properties.cc ?? []))
    expect(codes.size).toBeGreaterThan(150)
    for (const code of codes) expect(code).toMatch(/^[A-Z]{2}$/)
    const labelled = read<Feature>("world-labels").map((f) => f.properties.cc)
    expect(new Set(labelled).size).toBe(labelled.length)
    // The neighbourhood's countries too, though the finer sheet draws them: they are named on the world sheet.
    expect(labelled).toEqual(expect.arrayContaining([...codes, "BE", "NL", "LU"]))
  })
})
