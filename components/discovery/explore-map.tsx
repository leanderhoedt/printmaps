"use client"

import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { Component, useCallback, useState, type ReactNode } from "react"

import { Checkbox } from "@/components/ui/checkbox"
import { exploreHref, type Box, type DiscoveryQuery } from "@/lib/discovery/query"
import type { MapShop } from "@/lib/map/shops"
import { messages } from "@/lib/messages"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// The map slot on /explore (ticket 11, ADR-0006): MapLibre loads only here, on demand, over the static plate the page
// renders. Loading says so; if the library, WebGL or the chunk fails, the plate stays with the "Map unavailable" note
// and the list keeps working (COMPONENT-STATES §3 "Map loading", "Map unavailable"). Ticket 20: when the visitor
// moves the map and "Update results when the map moves" is on (always on phones, where the list follows the view),
// the view goes into the link as a new history entry, so the results follow and Back returns to the view before.
const m = messages.explore
const t = m.map
const PHONE = "(max-width: 767px)"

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

export function ExploreMap({
  shops,
  view,
  query,
}: {
  shops: MapShop[]
  view?: Box
  query: DiscoveryQuery
}) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const onState = useCallback((next: "ready" | "failed") => setState(next), [])
  const router = useRouter()
  const [follow, setFollow] = useState(true)
  const onMove = useCallback(
    (next: Box) => {
      if (!follow && !window.matchMedia(PHONE).matches) return
      router.push(exploreHref({ ...query, cursor: undefined, bbox: next }), { scroll: false })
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
      {state === "failed" ? (
        <div className={cn(panel, "absolute inset-x-4 top-4 z-10 p-4 text-(length:--fs-small)")}>
          <p className="font-medium">{t.unavailableTitle}</p>
          <p className="text-muted-foreground">{t.unavailableBody}</p>
        </div>
      ) : (
        <>
          <MapBoundary onFail={() => setState("failed")}>
            <AtlasMap shops={shops} view={view} onState={onState} onMove={onMove} />
          </MapBoundary>
          {state === "ready" ? (
            <label
              className={cn(
                panel,
                "absolute top-4 left-4 z-10 inline-flex min-h-11 cursor-pointer items-center gap-2.5 px-3 text-(length:--fs-small) font-medium max-md:hidden",
              )}
            >
              <Checkbox checked={follow} onCheckedChange={(on) => setFollow(on === true)} />
              {m.followMap}
            </label>
          ) : null}
        </>
      )}
    </div>
  )
}
