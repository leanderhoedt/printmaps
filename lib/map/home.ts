import { isWide, type Box } from "@/lib/discovery/query"

// The Belgian neighbourhood (geo-expansion ticket 18): where the map was held before it reached the world. That hold is
// what places Belgium in its approved framing on many screens (the landing at 1280 wide would otherwise open below
// DETAIL_ZOOM), so a first framing within it keeps it. Small on purpose: the landing's first load imports this.

/** Belgium, as the static plate draws it (lib/map/atlas-style.ts MAP_VIEW). */
export const BELGIUM: Box = [2.45, 49.45, 6.5, 51.56]
export const HOME: Box = [-2.5, 47.2, 10.5, 54.8]

type Point = { lng: number; lat: number }

export const inHome = ({ lng, lat }: Point) =>
  lng >= HOME[0] && lat >= HOME[1] && lng <= HOME[2] && lat <= HOME[3]

/**
 * Whether a first framing is held inside HOME (and to DETAIL_ZOOM or closer) while the map is made: one within it,
 * unless it frames a linked view too wide to search, which the map shows as linked.
 */
export const holdsHome = ([west, south, east, north]: Box, linked?: Box) =>
  inHome({ lng: west, lat: south }) &&
  inHome({ lng: east, lat: north }) &&
  !(linked && isWide(linked))

/**
 * The landing's first view: Belgium on a wide map, and on a small one too once a shop lies outside HOME (framing the
 * shops would then leave Belgium's framing); otherwise none, and the map frames the shops.
 */
export const landingFraming = (shops: Point[], wide: boolean) =>
  wide || !shops.every(inHome) ? BELGIUM : undefined
