import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  StyleSpecification,
} from "maplibre-gl"

// The Printed Atlas base map (tickets 11 and 22): the style of the approved validation design
// (docs/brand/validation/landing/atlas-map.js) over Natural Earth layers, public domain, built by
// docs/brand/validation/landing/data/build-geo.py and served from /map: a lightweight world sheet (geo-expansion ticket
// 18) and, over Belgium's neighbourhood, finer 1:10m layers. Country, ocean and city names are HTML labels. With
// street tiles configured (ticket 22, docs/operations/MAP-TILES.md), from STREET_ZOOM the Protomaps basemap schema (v4,
// OpenStreetMap, ODbL) draws over it streets, water, parks, buildings and restrained street and neighbourhood names, with
// self-hosted Noto Sans glyphs and no sprite; the sheet stays underneath, for a tile outage. Every colour is a map token
// read from the page (DESIGN-TOKENS "Map tokens"), so dark mode follows.

export type MapTokens = {
  land: string
  water: string
  park: string
  street: string
  arterial: string
  rail: string
  boundary: string
  label: string
  ink: string
}

/** The CSS custom property behind each token. */
export const MAP_TOKEN_VARS: Record<keyof MapTokens, string> = {
  land: "--map-land",
  water: "--map-water",
  park: "--map-park",
  street: "--map-street",
  arterial: "--map-arterial",
  rail: "--map-rail",
  boundary: "--map-boundary",
  label: "--map-label",
  ink: "--ink",
}

/**
 * Street tiles (ticket 22): a TileJSON URL of the Protomaps basemap schema (v4), where the label glyphs are, and the
 * page's language, for town names.
 */
export type Streets = { tiles: string; glyphs: string; locale?: string }
/** The languages a town may be named in besides its own name (Belgium's, and the site's English). */
const NAME_LOCALES = ["en", "nl", "fr"]
/**
 * A town's name (owner ruling, 2026-11-09): in the page's language (`<html lang>`, English today; Dutch and French
 * when the site has them) where OpenStreetMap has it ("Ghent" on an English page), with its own name beneath when that
 * differs ("Gent"); otherwise its own name alone. Never a translation of our own; another language, or none, gives
 * the town's own name.
 */
export function townName(locale: string | undefined): ExpressionSpecification {
  const own: ExpressionSpecification = ["get", "name"]
  const language = locale?.toLowerCase().split("-")[0]
  if (!language || !NAME_LOCALES.includes(language)) return own
  const named: ExpressionSpecification = ["coalesce", ["get", `name:${language}`], own]
  return [
    "case",
    ["any", ["!", ["has", "name"]], ["==", named, own]],
    named,
    ["format", named, {}, "\n", {}, own, { "font-scale": 0.75 }],
  ]
}
/**
 * From this zoom the street tiles draw (covering the sheet) and name places, so the sheet's HTML names give way. Below
 * it the Natural Earth sheet alone: z7–11 tiles would be most of a session's bytes for little a sheet does not show
 * (TILE-OPTIONS.md).
 */
export const STREET_ZOOM = 11
/** The street tiles' source id in the style. */
export const STREET_SOURCE = "streets"
/** The credit the tiles' licence requires (ODbL), shown while they draw. */
export const STREET_ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>'
const REGULAR = ["Noto Sans Regular"]
const MEDIUM = ["Noto Sans Medium"]
const PARKS = [
  "park",
  "forest",
  "wood",
  "nature_reserve",
  "grass",
  "garden",
  "golf_course",
  "recreation_ground",
  "cemetery",
  "playground",
  "protected_area",
  "national_park",
  "meadow",
]
const NEIGHBOURHOODS = ["neighbourhood", "macrohood", "microhood", "suburb", "quarter"]
const width = (stops: [number, number][]) =>
  ["interpolate", ["exponential", 1.6], ["zoom"], ...stops.flat()] as ExpressionSpecification

/** The street layers over the sheet, in drawing order. */
function streetLayers(t: MapTokens, locale?: string): LayerSpecification[] {
  const tiles = { source: STREET_SOURCE, minzoom: STREET_ZOOM } as const
  const kind = (...kinds: string[]): FilterSpecification => [
    "in",
    ["get", "kind"],
    ["literal", kinds],
  ]
  const halo = { "text-halo-color": t.land, "text-halo-width": 1.5, "text-halo-blur": 0.5 }
  return [
    // Opaque land: where tiles draw, they cover the sheet's coarse roads and rivers; where they fail, the sheet shows.
    {
      id: "s-earth",
      type: "fill",
      ...tiles,
      "source-layer": "earth",
      paint: { "fill-color": t.land },
    },
    {
      id: "s-parks",
      type: "fill",
      ...tiles,
      "source-layer": "landuse",
      filter: kind(...PARKS),
      paint: { "fill-color": t.park },
    },
    {
      id: "s-water",
      type: "fill",
      ...tiles,
      "source-layer": "water",
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: { "fill-color": t.water },
    },
    {
      id: "s-waterways",
      type: "line",
      ...tiles,
      "source-layer": "water",
      filter: ["==", ["geometry-type"], "LineString"],
      layout: round,
      paint: {
        "line-color": t.water,
        "line-width": width([
          [11, 0.8],
          [16, 4],
        ]),
      },
    },
    {
      id: "s-buildings",
      type: "fill",
      source: STREET_SOURCE,
      minzoom: 14,
      "source-layer": "buildings",
      paint: {
        "fill-color": t.ink,
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14, 0, 15, 0.06],
      },
    },
    {
      id: "s-paths",
      type: "line",
      source: STREET_SOURCE,
      minzoom: 15,
      "source-layer": "roads",
      filter: kind("path"),
      paint: { "line-color": t.street, "line-width": 1, "line-dasharray": [2, 1.5] },
    },
    {
      id: "s-rail",
      type: "line",
      ...tiles,
      "source-layer": "roads",
      filter: kind("rail"),
      paint: { "line-color": t.rail, "line-width": 1, "line-dasharray": [3, 3] },
    },
    {
      id: "s-minor",
      type: "line",
      source: STREET_SOURCE,
      minzoom: 13,
      "source-layer": "roads",
      filter: kind("minor_road", "other"),
      layout: round,
      paint: {
        "line-color": t.street,
        "line-width": width([
          [13, 0.6],
          [17, 9],
        ]),
      },
    },
    {
      id: "s-medium",
      type: "line",
      ...tiles,
      "source-layer": "roads",
      filter: kind("medium_road"),
      layout: round,
      paint: {
        "line-color": t.street,
        "line-width": width([
          [11, 0.8],
          [17, 12],
        ]),
      },
    },
    {
      id: "s-major",
      type: "line",
      ...tiles,
      "source-layer": "roads",
      filter: kind("major_road", "highway"),
      layout: round,
      paint: {
        "line-color": t.arterial,
        "line-width": width([
          [11, 1.4],
          [17, 16],
        ]),
      },
    },
    {
      id: "s-street-names",
      type: "symbol",
      source: STREET_SOURCE,
      minzoom: 14,
      "source-layer": "roads",
      filter: kind("major_road", "medium_road", "minor_road"),
      layout: {
        "symbol-placement": "line",
        "text-field": ["get", "name"],
        "text-font": REGULAR,
        "text-size": ["interpolate", ["linear"], ["zoom"], 14, 10, 17, 13],
        "text-letter-spacing": 0.02,
      },
      paint: { "text-color": t.label, ...halo },
    },
    {
      id: "s-neighbourhoods",
      type: "symbol",
      source: STREET_SOURCE,
      minzoom: 13,
      "source-layer": "places",
      filter: kind(...NEIGHBOURHOODS),
      layout: {
        "text-field": ["get", "name"],
        "text-font": MEDIUM,
        "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10, 16, 12],
        "text-transform": "uppercase",
        "text-letter-spacing": 0.12,
        "text-max-width": 8,
      },
      paint: { "text-color": t.label, ...halo },
    },
    {
      id: "s-places",
      type: "symbol",
      ...tiles,
      "source-layer": "places",
      filter: kind("locality"),
      layout: {
        // Streets and neighbourhoods keep their own names; towns are named in the page's language too (townName).
        "text-field": townName(locale),
        "text-font": MEDIUM,
        "text-size": ["interpolate", ["linear"], ["zoom"], 11, 12, 15, 16],
        "text-max-width": 8,
      },
      paint: { "text-color": t.label, ...halo },
    },
  ]
}

export const MAP_SOURCES = {
  world: "/map/world.geojson",
  "world-borders": "/map/world-borders.geojson",
  countries: "/map/countries.geojson",
  borders: "/map/borders.geojson",
  rivers: "/map/rivers.geojson",
  urban: "/map/urban.geojson",
  roads: "/map/roads.geojson",
  rail: "/map/rail.geojson",
} as const

/** Belgium, framed as the validation design frames it (data/view.json). The map itself pans to the world's edges. */
export const MAP_VIEW: [[number, number], [number, number]] = [
  [2.45, 49.45],
  [6.5, 51.56],
]
/**
 * The Belgian neighbourhood: a first framing within it is held inside these (and to DETAIL_ZOOM or closer), then the map
 * is freed. On many screens this limit is what places Belgium in its approved framing (the landing at 1280 wide would
 * otherwise open below DETAIL_ZOOM).
 */
export const HOME_BOUNDS: [[number, number], [number, number]] = [
  [-2.5, 47.2],
  [10.5, 54.8],
]
/**
 * From this zoom the Belgian neighbourhood's detail, names and fine grid, drawn for that scale; below it the world's:
 * ocean and country names and a 15° grid.
 */
export const DETAIL_ZOOM = 5

/** The countries the finer countries.geojson draws, by their Natural Earth three letters (build-geo.py COUNTRIES). */
const DETAIL_ISO: Record<string, string> = {
  BE: "BEL",
  DE: "DEU",
  FR: "FRA",
  GB: "GBR",
  LU: "LUX",
  NL: "NLD",
}
/**
 * The countries with published shops are land in front, the others a step back, 30% toward the water (ADR-0012 §2): an
 * opaque mix of the two tokens, so the finer sheet over the world's shows no seam.
 */
const landFill = (t: MapTokens, property: string, codes: string[]): ExpressionSpecification => [
  "interpolate",
  ["linear"],
  ["case", ["in", ["get", property], ["literal", codes]], 1, 0.7],
  0,
  t.water,
  1,
  t.land,
]
const round = { "line-join": "round", "line-cap": "round" } as const

/** A graticule every `step` degrees across the world's flat sheet: the plate's grid. */
function graticule(step: number) {
  const [w, s, e, n] = [-180, -85, 180, 85]
  const lines: {
    type: "Feature"
    properties: object
    geometry: { type: "LineString"; coordinates: number[][] }
  }[] = []
  for (let x = Math.ceil(w / step) * step; x <= e; x += step)
    lines.push({
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [
          [x, s],
          [x, n],
        ],
      },
    })
  for (let y = Math.ceil(s / step) * step; y <= n; y += step)
    lines.push({
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: [
          [w, y],
          [e, y],
        ],
      },
    })
  return { type: "geojson" as const, data: { type: "FeatureCollection" as const, features: lines } }
}

/** `covered`: the ISO codes of the countries with published shops. */
export function atlasStyle(
  t: MapTokens,
  streets?: Streets,
  covered: string[] = [],
): StyleSpecification {
  const borderPaint = { "line-color": t.boundary, "line-width": 1.2, "line-dasharray": [1, 2] }
  const gridPaint = { "line-color": t.ink, "line-width": 0.8 }
  const layers: LayerSpecification[] = [
    { id: "sea", type: "background", paint: { "background-color": t.water } },
    {
      id: "world",
      type: "fill",
      source: "world",
      paint: { "fill-color": landFill(t, "cc", covered) },
    },
    {
      id: "land",
      type: "fill",
      source: "countries",
      paint: {
        "fill-color": landFill(
          t,
          "iso",
          covered.flatMap((code) => DETAIL_ISO[code] ?? []),
        ),
      },
    },
    {
      id: "urban",
      type: "fill",
      source: "urban",
      minzoom: DETAIL_ZOOM,
      paint: {
        "fill-color": t.ink,
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0.04, 10, 0.07, 12, 0.03],
      },
    },
    // The world's grid hides once the fine one, whose lines include its own, takes over.
    {
      id: "grat-world",
      type: "line",
      source: "grat-world",
      paint: { ...gridPaint, "line-opacity": ["step", ["zoom"], 0.08, DETAIL_ZOOM, 0] },
    },
    {
      id: "grat",
      type: "line",
      source: "grat",
      minzoom: DETAIL_ZOOM,
      paint: { ...gridPaint, "line-opacity": 0.08 },
    },
    {
      id: "rivers",
      type: "line",
      source: "rivers",
      minzoom: DETAIL_ZOOM,
      layout: round,
      paint: {
        "line-color": t.water,
        "line-width": ["interpolate", ["linear"], ["zoom"], 6, 1, 12, 4],
      },
    },
    {
      id: "rail",
      type: "line",
      source: "rail",
      minzoom: 8,
      paint: { "line-color": t.rail, "line-width": 1, "line-dasharray": [3, 3] },
    },
    {
      id: "roads",
      type: "line",
      source: "roads",
      minzoom: 6.5,
      layout: round,
      paint: {
        "line-color": t.arterial,
        "line-width": ["interpolate", ["linear"], ["zoom"], 6.5, 0.6, 12, 3.6],
      },
    },
    {
      id: "world-borders",
      type: "line",
      source: "world-borders",
      layout: round,
      paint: borderPaint,
    },
    { id: "borders", type: "line", source: "borders", layout: round, paint: borderPaint },
  ]
  const onTop = (l: LayerSpecification) =>
    ["grat-world", "grat", "world-borders", "borders"].includes(l.id)
  return {
    version: 8,
    sources: {
      ...Object.fromEntries(
        Object.entries(MAP_SOURCES).map(([id, url]) => [id, { type: "geojson", data: url }]),
      ),
      "grat-world": graticule(15),
      grat: graticule(0.5),
      ...(streets && {
        [STREET_SOURCE]: { type: "vector", url: streets.tiles, attribution: STREET_ATTRIBUTION },
      }),
    } as StyleSpecification["sources"],
    // The street layers go under the plate's grids and dotted borders, which stay on top at every zoom.
    layers: streets
      ? [
          ...layers.filter((l) => !onTop(l)),
          ...streetLayers(t, streets.locale),
          ...layers.filter(onTop),
        ]
      : layers,
    ...(streets && { glyphs: streets.glyphs }),
  }
}

/**
 * The Belgian neighbourhood's names, from DETAIL_ZOOM (the validation design's data/view.json); their text is in
 * messages. `country`: the one a name stands for, so its world name is only written below that zoom.
 */
export const MAP_LABELS = [
  { key: "belgium", country: "BE", at: [5.12, 50.1] },
  { key: "netherlands", country: "NL", at: [5.22, 51.74] },
  { key: "france", country: "FR", at: [3.35, 49.82] },
  { key: "germany", country: "DE", at: [6.9, 50.42] },
  { key: "northSea", at: [2.62, 51.47] },
] as const satisfies readonly { key: string; country?: string; at: [number, number] }[]

/** Where the oceans' names are written, below DETAIL_ZOOM; their text is in messages. */
export const OCEAN_LABELS = [
  { key: "atlantic", at: [-38, 33] },
  { key: "pacific", at: [-135, 5] },
  { key: "indian", at: [78, -25] },
  { key: "arctic", at: [-20, 78] },
] as const satisfies readonly { key: string; at: [number, number] }[]
