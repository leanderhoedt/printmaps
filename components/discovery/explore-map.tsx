"use client"

import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { Component, useCallback, useState, type ReactNode } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { exploreHref, type Box, type DiscoveryQuery } from "@/lib/discovery/query"
import { checkboxLabel } from "@/lib/field-control"
import { PHONE } from "@/lib/map/shell"
import type { MapShop } from "@/lib/map/shops"
import { useShownMarkers } from "./result-pages"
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
// view wider than a search takes (MAX_BOX_DEG2) leaves the box out of the link: the search runs without it.
const m = messages.explore
const t = m.map

const AtlasMap = dynamic(() => import("./atlas-map").then((mod) => mod.AtlasMap), { ssr: false })

class MapBoundary extends Component<
  { children: ReactNode; onFail: () => void },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    this.props.onFail()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function ExploreMap({ shops: page, query }: { shops: MapShop[]; query: DiscoveryQuery }) {
  // Ticket 91: the markers of every shown card, the pages kept by Show more included.
  const shops = useShownMarkers() ?? page
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const onState = useCallback((next: "ready" | "failed") => setState(next), [])
  const router = useRouter()
  const [follow, setFollow] = useState(true)
  const onMove = useCallback(
    (next: Box | null) => {
      if (!follow && !window.matchMedia(PHONE).matches) return false
      const href = exploreHref({ ...query, cursor: undefined, bbox: next ?? undefined })
      if (href === exploreHref({ ...query, cursor: undefined })) return false
      router.push(href, { scroll: false })
      return true
    },
    [follow, query, router],
  )
  return (
    <div className="atlas-map absolute inset-0" data-state={state}>
      <p role="status" className="sr-only">
        {state === "loading"
          ? t.loading
          : state === "ready"
            ? t.ready.replace("{n}", String(shops.length))
            : `${t.unavailableTitle} ${t.unavailableBody}`}
      </p>
      {/* The plate's credit while the live map loads (ticket 18: attribution in every state); then the map's own. */}
      {state === "loading" ? <p className="map-credit">{t.attribution}</p> : null}
      {state === "failed" ? (
        <div className={cn(panel, "absolute inset-x-4 top-4 z-10 p-4 text-(length:--fs-small)")}>
          <p className="font-medium">{t.unavailableTitle}</p>
          <p className="text-muted-foreground">{t.unavailableBody}</p>
          <p className="mt-2 t-caption">{t.attribution}</p>
        </div>
      ) : (
        <>
          <MapBoundary onFail={() => setState("failed")}>
            <AtlasMap shops={shops} view={query.bbox} onState={onState} onMove={onMove} />
          </MapBoundary>
          {state === "ready" ? (
            <Label
              className={cn(checkboxLabel, panel, "absolute top-4 left-4 z-10 px-3 max-md:hidden")}
            >
              <Checkbox checked={follow} onCheckedChange={(on) => setFollow(on === true)} />
              {m.followMap}
            </Label>
          ) : null}
        </>
      )}
    </div>
  )
}
