"use client"

import dynamic from "next/dynamic"
import { useMemo } from "react"

import { MapSlot } from "@/components/discovery/map-slot"
import type { Country } from "@/lib/countries"
import type { Box } from "@/lib/discovery/query"
import type { MapShop } from "@/lib/map/shops"

// Ticket 21 (FR-014, ADR-0005): the profile's mini-map, the same dynamic map leaf as Explore and the landing, over the
// static plate the page renders (its loading and failure states: the profile stays whole without it). A locator, as
// the prototype's plate: one marker (an exact listing's published point, or the dashed marker at its town's reference
// point), no panning, zooming or selecting, and its credit always visible. Framed so a city-level marker always shows:
// the view holds at least its whole town's area, a quarter being the rule (ADR-0005 §5).
const AtlasMap = dynamic(
  () => import("@/components/discovery/atlas-map").then((mod) => mod.AtlasMap),
  { ssr: false },
)

/** A box around the point of `km2` square kilometres. */
function around(lng: number, lat: number, km2: number): Box {
  const half = Math.sqrt(km2) / 2
  const dLat = half / 111.32
  const dLng = half / (111.32 * Math.cos((lat * Math.PI) / 180))
  return [lng - dLng, lat - dLat, lng + dLng, lat + dLat]
}

export function ProfileMap({ shop, published }: { shop: MapShop; published: Country[] }) {
  const shops = useMemo(() => [shop], [shop])
  // An exact pin: about 2 km across; a town: its whole area (at least 25 km²).
  const view = useMemo(
    () => around(shop.lng, shop.lat, shop.placeKm2 === null ? 4 : Math.max(25, shop.placeKm2)),
    [shop],
  )
  return (
    <MapSlot count={1}>
      {({ onState }) => (
        // Inert: nothing on it moves or opens (its status and the figure's caption say what it shows).
        <div inert className="size-full [&_.maplibregl-ctrl-group]:hidden">
          <AtlasMap shops={shops} published={published} view={view} onState={onState} />
        </div>
      )}
    </MapSlot>
  )
}
