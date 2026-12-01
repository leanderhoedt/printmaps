import { describe, expect, it } from "vitest"

import {
  atlasStyle,
  DETAIL_ZOOM,
  MAP_SOURCES,
  STREET_ATTRIBUTION,
  STREET_ZOOM,
  type MapTokens,
  townName,
} from "../../lib/map/atlas-style"

// Ticket 11 (DESIGN-TOKENS "Map tokens", ADR-0006): the development basemap is the Printed Atlas style over public-domain
// Natural Earth layers served from /map. Every colour comes from the map tokens the page passes in, and nothing loads
// from a tile, glyph or sprite server.
const TOKENS: MapTokens = {
  land: "land",
  water: "water",
  park: "park",
  street: "street",
  arterial: "arterial",
  rail: "rail",
  boundary: "boundary",
  label: "label",
  ink: "ink",
}
const STREETS = {
  tiles: "https://tiles.example/belgium.json",
  glyphs: "http://localhost/map/fonts/{fontstack}/{range}.pbf",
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
      if (typeof url === "string") expect(url).toMatch(/^\/map\/[a-z-]+\.geojson$/)
    expect(Object.keys(MAP_SOURCES).sort()).toEqual([
      "borders",
      "countries",
      "rail",
      "rivers",
      "roads",
      "urban",
      "world",
      "world-borders",
    ])
  })

  it("paints every layer with the map tokens it is given, nothing else", () => {
    const paints = atlasStyle(TOKENS)
      .layers.filter((l) => l.id !== "world" && l.id !== "land") // a mix of two tokens: below
      .flatMap((l) =>
        Object.entries(("paint" in l && l.paint) || {}).filter(([k]) => k.endsWith("-color")),
      )
    expect(paints.length).toBeGreaterThan(5)
    for (const [, value] of paints) expect(Object.values(TOKENS)).toContain(value)
  })

  // Geo-expansion ticket 18: the countries with published shops are land in front, the others a step back, on the world
  // sheet (by ISO code) and on the Belgian neighbourhood's finer sheet (by Natural Earth's three letters).
  it("puts the countries with published shops in front, on the world sheet and the finer one", () => {
    const layers = atlasStyle(TOKENS, undefined, ["BE", "US"]).layers
    for (const [id, property, codes] of [
      ["world", "cc", ["BE", "US"]],
      ["land", "iso", ["BEL"]],
    ] as const) {
      const layer = layers.find((l) => l.id === id)!
      // Land, or 30% toward the water: mixed from the two tokens and opaque, so the two sheets meet without a seam.
      expect("paint" in layer && layer.paint).toEqual({
        "fill-color": [
          "interpolate",
          ["linear"],
          ["case", ["in", ["get", property], ["literal", codes]], 1, 0.7],
          0,
          "water",
          1,
          "land",
        ],
      })
    }
    // None published: nothing is put forward as covered (ADR-0012 §2).
    const none = atlasStyle(TOKENS).layers.find((l) => l.id === "world")!
    expect(JSON.stringify("paint" in none && none.paint)).toContain('["literal",[]]')
  })

  it("keeps the neighbourhood's fine detail and its grid to the zooms it was drawn for", () => {
    const layers = atlasStyle(TOKENS).layers
    for (const id of ["urban", "rivers", "grat"])
      expect(layers.find((l) => l.id === id)!.minzoom, id).toBe(DETAIL_ZOOM)
  })

  // Ticket 22: street tiles from configuration, over the sheet from STREET_ZOOM, with the OSM credit and self-hosted
  // glyphs; the sheet's own roads, towns, rivers and rail give way there.
  it("adds the street tiles from STREET_ZOOM, with their credit and the site's glyphs, in token colours only", () => {
    const style = atlasStyle(TOKENS, STREETS)
    expect(style.sources.streets).toEqual({
      type: "vector",
      url: STREETS.tiles,
      attribution: STREET_ATTRIBUTION,
    })
    expect(STREET_ATTRIBUTION).toContain("https://www.openstreetmap.org/copyright")
    expect(style.glyphs).toBe(STREETS.glyphs)
    expect(style.sprite).toBeUndefined()
    const street = style.layers.filter((l) => "source" in l && l.source === "streets")
    expect(street.length).toBeGreaterThan(8)
    for (const l of street) expect(l.minzoom, l.id).toBeGreaterThanOrEqual(STREET_ZOOM)
    // The sheet stays underneath at every zoom, for a tile outage; the tiles' opaque land covers it where they draw.
    for (const id of ["urban", "rivers", "rail", "roads"])
      expect(style.layers.find((l) => l.id === id)!.maxzoom, id).toBeUndefined()
    const order = style.layers.map((l) => l.id)
    expect(order.indexOf("s-earth")).toBeGreaterThan(order.indexOf("roads"))
    // The plate's grids and dotted borders stay on top of the street tiles.
    expect(order.slice(-4)).toEqual(["grat-world", "grat", "world-borders", "borders"])
    const colours = style.layers
      .filter((l) => l.id !== "world" && l.id !== "land")
      .flatMap((l) =>
        Object.entries(("paint" in l && l.paint) || {}).filter(([k]) => k.endsWith("-color")),
      )
    for (const [, value] of colours) expect(Object.values(TOKENS)).toContain(value)
    // Labels: street names along the line, neighbourhoods and towns, in the site's glyphs only.
    const fonts = street.flatMap(
      (l) => ("layout" in l && (l.layout as { "text-font"?: string[] })?.["text-font"]) || [],
    )
    expect(new Set(fonts)).toEqual(new Set(["Noto Sans Regular", "Noto Sans Medium"]))
  })

  it("without street tiles is the sheet alone, as before", () => {
    const style = atlasStyle(TOKENS)
    expect(style.sources.streets).toBeUndefined()
    expect(style.layers.every((l) => !("maxzoom" in l) || l.maxzoom === undefined)).toBe(true)
  })
})

describe("townName (owner ruling, 2026-11-09)", () => {
  it("names a town in the page's language where the data has it, its own name beneath, never invented", () => {
    const own = ["get", "name"]
    for (const [locale, language] of [
      ["en", "en"],
      ["nl", "nl"],
      ["fr", "fr"],
      ["en-GB", "en"],
      ["NL-be", "nl"],
    ]) {
      const named = ["coalesce", ["get", `name:${language}`], own]
      expect(townName(locale)).toEqual([
        "case",
        ["any", ["!", ["has", "name"]], ["==", named, own]],
        named,
        ["format", named, {}, "\n", {}, own, { "font-scale": 0.75 }],
      ])
    }
    // Any other language, or none: the town's own name only.
    for (const locale of ["de", "", undefined]) expect(townName(locale)).toEqual(own)
  })

  it("is what the town layer draws, for the page's language", () => {
    const places = atlasStyle(TOKENS, { ...STREETS, locale: "fr" }).layers.find(
      (l) => l.id === "s-places",
    )
    expect((places as { layout: Record<string, unknown> }).layout["text-field"]).toEqual(
      townName("fr"),
    )
    // Streets and neighbourhoods keep their own names in every language.
    for (const id of ["s-street-names", "s-neighbourhoods"]) {
      const layer = atlasStyle(TOKENS, { ...STREETS, locale: "fr" }).layers.find((l) => l.id === id)
      expect((layer as { layout: Record<string, unknown> }).layout["text-field"]).toEqual([
        "get",
        "name",
      ])
    }
  })
})
