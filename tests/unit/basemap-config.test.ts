import { describe, expect, it } from "vitest"

import { basemapProblem } from "../../lib/map/basemap-config"

// Ticket 22 (FR-009, D-057; TEST-SEAMS S8 build guard): next.config.ts refuses to build for any deployment without
// street tiles, so no deployment ships a map that is blank at street zoom. A local build may go without.
const site = { NEXT_PUBLIC_SITE_URL: "https://atlas.example", DEMO_MODE: "false" }
describe("street tiles guard", () => {
  it("fails a deployment build without an https tile source", () => {
    for (const NEXT_PUBLIC_MAP_TILES_URL of [
      undefined,
      "",
      "http://tiles.example/belgium.json",
      "tiles",
    ])
      expect(
        basemapProblem({ ...site, NEXT_PUBLIC_MAP_TILES_URL }),
        String(NEXT_PUBLIC_MAP_TILES_URL),
      ).toMatch(/NEXT_PUBLIC_MAP_TILES_URL/)
    expect(basemapProblem({})).toMatch(/FR-009/) // no site URL: treated as a deployment
  })

  it("passes with street tiles or a provider's style, and lets a local build go without", () => {
    expect(
      basemapProblem({
        ...site,
        NEXT_PUBLIC_MAP_TILES_URL: "https://tiles.atlas.example/belgium.json",
      }),
    ).toBeNull()
    expect(
      basemapProblem({ ...site, NEXT_PUBLIC_MAP_STYLE_URL: "https://provider.example/style.json" }),
    ).toBeNull()
    expect(basemapProblem({ NEXT_PUBLIC_SITE_URL: "http://localhost:3100" })).toBeNull()
    expect(basemapProblem({ DEMO_MODE: "true" })).toBeNull()
  })
})
