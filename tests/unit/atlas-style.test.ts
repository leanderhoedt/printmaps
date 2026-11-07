import { describe, expect, it } from "vitest"

import { atlasStyle, MAP_SOURCES, type MapTokens } from "../../lib/map/atlas-style"

// Ticket 11 (DESIGN-TOKENS "Map tokens", ADR-0006): the development basemap is the Printed Atlas style over public-domain
// Natural Earth layers served from /map. Every colour comes from the map tokens the page passes in, and nothing loads
// from a tile, glyph or sprite server.
const TOKENS: MapTokens = {
  land: "land",
  water: "water",
  arterial: "arterial",
  rail: "rail",
  boundary: "boundary",
  ink: "ink",
}

describe("atlasStyle", () => {
  it("reads only its own Natural Earth files and no tile, glyph or sprite server", () => {
    const style = atlasStyle(TOKENS)
    expect(style.glyphs).toBeUndefined()
    expect(style.sprite).toBeUndefined()
    const urls = Object.values(style.sources).map((s) =>
      "data" in s ? s.data : "url" in s ? s.url : null,
    )
    for (const url of urls)
      if (typeof url === "string") expect(url).toMatch(/^\/map\/[a-z]+\.geojson$/)
    expect(Object.keys(MAP_SOURCES).sort()).toEqual([
      "borders",
      "countries",
      "rail",
      "rivers",
      "roads",
      "urban",
    ])
  })

  it("paints every layer with the map tokens it is given, nothing else", () => {
    const paints = atlasStyle(TOKENS).layers.flatMap((l) =>
      Object.entries(("paint" in l && l.paint) || {}).filter(([k]) => k.endsWith("-color")),
    )
    expect(paints.length).toBeGreaterThan(5)
    for (const [, value] of paints) expect(Object.values(TOKENS)).toContain(value)
  })

  it("puts Belgium on land colour and the neighbours a step back", () => {
    const layers = atlasStyle(TOKENS).layers
    const be = layers.find((l) => l.id === "land-be")!
    const others = layers.find((l) => l.id === "land")!
    expect("paint" in be && be.paint).toMatchObject({ "fill-color": "land" })
    expect("paint" in others && others.paint).toMatchObject({ "fill-color": "land" })
    expect(
      ("paint" in others && (others.paint as Record<string, unknown>)["fill-opacity"]) as number,
    ).toBeLessThan(1)
  })
})
