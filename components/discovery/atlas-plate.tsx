import "server-only"

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { MAP_VIEW } from "@/lib/map/atlas-style"

// The static atlas plate (COMPONENT-STATES §3 "Map loading"): Belgium and its neighbours from the same Natural Earth file
// the live map draws (public/map/countries.geojson, public domain), in the map tokens. It shows at once, the live map
// fades in over it, and it stays if the map never loads. Decorative: the list carries the results. Ticket 90: beside an
// empty scope it marks the searched place (`mark`, its reference point); the panel beside it names the place.

type Countries = {
  features: {
    properties: { iso: string }
    geometry: { type: string; coordinates: number[][][] | number[][][][] }
  }[]
}

const WIDTH = 800
const [[WEST, SOUTH], [EAST, NORTH]] = MAP_VIEW
// Equirectangular, with longitude scaled by the cosine of the middle latitude, so Belgium keeps its shape.
const SCALE_X = Math.cos((((SOUTH + NORTH) / 2) * Math.PI) / 180)
const HEIGHT = Math.round((WIDTH * (NORTH - SOUTH)) / ((EAST - WEST) * SCALE_X))
const x = (lng: number) => (((lng - WEST) / (EAST - WEST)) * WIDTH).toFixed(1)
const y = (lat: number) => (((NORTH - lat) / (NORTH - SOUTH)) * HEIGHT).toFixed(1)

/** One path per country, every third point kept: a plate, not a survey. Built once per server process. */
function paths() {
  const data = JSON.parse(
    readFileSync(join(process.cwd(), "public/map/countries.geojson"), "utf8"),
  ) as Countries
  return data.features.map((f) => {
    const polygons = (
      f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates
    ) as number[][][][]
    const d = polygons
      .flatMap((rings) =>
        rings.map(
          (ring) =>
            "M" +
            ring
              .filter((_, i) => i % 3 === 0 || i === ring.length - 1)
              .map(([lng, lat]) => `${x(lng!)} ${y(lat!)}`)
              .join("L") +
            "Z",
        ),
      )
      .join("")
    return { belgium: f.properties.iso === "BEL", d }
  })
}
let cached: ReturnType<typeof paths> | undefined

export function AtlasPlate({ mark }: { mark?: { lng: number; lat: number } | null }) {
  cached ??= paths()
  // A marked plate is centred on the mark, so cropping to its frame ("slice") never cuts the mark off.
  const box = mark
    ? `${Number(x(mark.lng)) - WIDTH / 2} ${Number(y(mark.lat)) - HEIGHT / 2} ${WIDTH} ${HEIGHT}`
    : `0 0 ${WIDTH} ${HEIGHT}`
  return (
    <svg
      viewBox={box}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute inset-0 size-full"
    >
      {cached.map((c, i) => (
        <path
          key={i}
          d={c.d}
          className={c.belgium ? "fill-(--map-land)" : "fill-(--map-land) opacity-70"}
        />
      ))}
      {mark ? (
        <g data-mark="place">
          <circle
            cx={x(mark.lng)}
            cy={y(mark.lat)}
            r="14"
            className="fill-none stroke-foreground stroke-2"
          />
          <circle cx={x(mark.lng)} cy={y(mark.lat)} r="5" className="fill-foreground" />
        </g>
      ) : null}
    </svg>
  )
}
