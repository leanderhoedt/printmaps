import type { FilterSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl"

// The development basemap (ticket 11; production tiles are ticket 22, DP-16): the Printed Atlas style from the approved
// validation design (docs/brand/validation/landing/atlas-map.js) over Natural Earth 1:10m layers, public domain, built
// by docs/brand/validation/landing/data/build-geo.py and served from /map. No tile, glyph or sprite server: place names
// are HTML labels. Every colour is a map token read from the page (DESIGN-TOKENS "Map tokens"), so dark mode follows.

export type MapTokens = {
  land: string
  water: string
  arterial: string
  rail: string
  boundary: string
  ink: string
}

/** The CSS custom property behind each token. */
export const MAP_TOKEN_VARS: Record<keyof MapTokens, string> = {
  land: "--map-land",
  water: "--map-water",
  arterial: "--map-arterial",
  rail: "--map-rail",
  boundary: "--map-boundary",
  ink: "--ink",
}

export const MAP_SOURCES = {
  countries: "/map/countries.geojson",
  borders: "/map/borders.geojson",
  rivers: "/map/rivers.geojson",
  urban: "/map/urban.geojson",
  roads: "/map/roads.geojson",
  rail: "/map/rail.geojson",
} as const

/** Belgium, framed as the validation design frames it (data/view.json), and how far the map may pan. */
export const MAP_VIEW: [[number, number], [number, number]] = [
  [2.45, 49.45],
  [6.5, 51.56],
]
export const MAP_BOUNDS: [[number, number], [number, number]] = [
  [-2.5, 47.2],
  [10.5, 54.8],
]

const BELGIUM: FilterSpecification = ["==", ["get", "iso"], "BEL"]
const round = { "line-join": "round", "line-cap": "round" } as const

/** A graticule every `step` degrees across the panning bounds: the plate's grid. */
function graticule(step: number) {
  const [[w, s], [e, n]] = MAP_BOUNDS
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

export function atlasStyle(t: MapTokens): StyleSpecification {
  const layers: LayerSpecification[] = [
    { id: "sea", type: "background", paint: { "background-color": t.water } },
    {
      id: "land",
      type: "fill",
      source: "countries",
      filter: ["!", BELGIUM] as FilterSpecification,
      paint: { "fill-color": t.land, "fill-opacity": 0.7 },
    },
    {
      id: "land-be",
      type: "fill",
      source: "countries",
      filter: BELGIUM,
      paint: { "fill-color": t.land },
    },
    {
      id: "urban",
      type: "fill",
      source: "urban",
      paint: {
        "fill-color": t.ink,
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0.04, 10, 0.07, 12, 0.03],
      },
    },
    {
      id: "grat",
      type: "line",
      source: "grat",
      paint: { "line-color": t.ink, "line-opacity": 0.08, "line-width": 0.8 },
    },
    {
      id: "rivers",
      type: "line",
      source: "rivers",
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
      id: "borders",
      type: "line",
      source: "borders",
      layout: round,
      paint: { "line-color": t.boundary, "line-width": 1.2, "line-dasharray": [1, 2] },
    },
  ]
  return {
    version: 8,
    sources: {
      ...Object.fromEntries(
        Object.entries(MAP_SOURCES).map(([id, url]) => [id, { type: "geojson", data: url }]),
      ),
      grat: graticule(0.5),
    } as StyleSpecification["sources"],
    layers,
  }
}

/** Country and sea names from the validation design's framing (data/view.json); place names come from /map/places. */
export const MAP_LABELS: { text: string; at: [number, number]; kind: "country" | "water" }[] = [
  { text: "BELGIUM", kind: "country", at: [5.12, 50.1] },
  { text: "NETHERLANDS", kind: "country", at: [5.22, 51.74] },
  { text: "FRANCE", kind: "country", at: [3.35, 49.82] },
  { text: "GERMANY", kind: "country", at: [6.9, 50.42] },
  { text: "North Sea", kind: "water", at: [2.62, 51.47] },
]
