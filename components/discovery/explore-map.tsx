"use client"

import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { useCallback, useState } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import type { Country } from "@/lib/countries"
import { exploreHref, isWide, type Box, type DiscoveryQuery } from "@/lib/discovery/query"
import { checkboxLabel } from "@/lib/field-control"
import { MAP_FIRST } from "@/lib/map/shell"
import { MapSlot } from "@/components/discovery/map-slot"
import { useShownMarkers } from "@/components/discovery/result-pages"
import exploreMessages from "@/messages/en/explore.json"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages }

// The map slot on /explore (ticket 11, ADR-0006): MapLibre loads only here, on demand, over the static plate the page
// renders. Loading says so; if the library, WebGL or the chunk fails, the plate stays with the "Map unavailable" note
// and the list keeps working (COMPONENT-STATES §3 "Map loading", "Map unavailable"). Ticket 20: when the visitor
// moves the map and "Update results when the map moves" is on (always on phones, where the list follows the view),
// the view goes into the link as a new history entry, so the results follow and Back returns to the view before. A
// view wider than a search takes (MAX_BOX_DEG2) goes in the link too, so the map keeps it, and the page says it is too
// wide to list instead of searching (geo-expansion ticket 18).
const m = messages.explore
const t = m.map

const AtlasMap = dynamic(() => import("./atlas-map").then((mod) => mod.AtlasMap), { ssr: false })

export function ExploreMap({ query, published }: { query: DiscoveryQuery; published: Country[] }) {
  // Ticket 91: the markers of every shown card, the pages kept by Show more included.
  const shops = useShownMarkers()
  const router = useRouter()
  const [follow, setFollow] = useState(true)
  const onMove = useCallback(
    (next: Box) => {
      if (!follow && !window.matchMedia(MAP_FIRST).matches) return false
      const wide = isWide(next)
      // A view the visitor moved to is no longer around their position (ticket 27).
      const href = exploreHref({
        ...query,
        cursor: undefined,
        near: undefined,
        bbox: wide ? undefined : next,
        wide: wide ? next : undefined,
      })
      if (href === exploreHref({ ...query, cursor: undefined })) return false
      router.push(href, { scroll: false })
      return true
    },
    [follow, query, router],
  )
  return (
    <MapSlot count={shops.length} unavailableBody={t.unavailableBody}>
      {({ onState, ready }) => (
        <>
          <AtlasMap
            shops={shops}
            published={published}
            view={query.bbox ?? query.wide}
            onState={onState}
            onMove={onMove}
            // Ticket 27: results around the visitor (a rounded view; the searched place gives way to it).
            onLocate={(box) =>
              router.push(
                exploreHref({
                  ...query,
                  place: undefined, // the view gives way to the visitor's place…
                  sort: query.sort === "distance" ? undefined : query.sort, // …and a distance order needs one
                  select: undefined, // the selected shop may be outside the new view
                  cursor: undefined,
                  bbox: box,
                  wide: undefined,
                  near: true,
                }),
                { scroll: false },
              )
            }
          />
          {ready ? (
            <Label
              className={cn(
                checkboxLabel,
                panel,
                "absolute top-4 left-4 z-10 px-3 max-md:hidden land:hidden",
              )}
            >
              <Checkbox checked={follow} onCheckedChange={(on) => setFollow(on === true)} />
              {m.followMap}
            </Label>
          ) : null}
        </>
      )}
    </MapSlot>
  )
}
