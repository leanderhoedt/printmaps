"use client"

import dynamic from "next/dynamic"

import { MapSlot } from "@/components/discovery/map-slot"
import type { MapShop } from "@/lib/map/shops"

// Ticket 21 (FR-014, ADR-0005): the profile's live mini-map, the same dynamic map leaf as Explore and the landing, over
// the static plate the page renders (its loading and failure states: the profile stays whole without it). One marker:
// the published point of an exact listing, or the dashed marker at its town's reference point.
const AtlasMap = dynamic(
  () => import("@/components/discovery/atlas-map").then((mod) => mod.AtlasMap),
  {
    ssr: false,
  },
)

export function ProfileMap({ shop }: { shop: MapShop }) {
  return (
    <MapSlot count={1}>{({ onState }) => <AtlasMap shops={[shop]} onState={onState} />}</MapSlot>
  )
}
