"use client"

import dynamic from "next/dynamic"
import { Component, useCallback, useState, type ReactNode } from "react"

import type { MapShop } from "@/lib/map/shops"
import { messages } from "@/lib/messages"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// The map slot on /explore (ticket 11, ADR-0006): MapLibre loads only here, on demand, over the static plate the page
// renders. Loading says so; if the library, WebGL or the chunk fails, the plate stays with the "Map unavailable" note
// and the list keeps working (COMPONENT-STATES §3 "Map loading", "Map unavailable").
const t = messages.explore.map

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

export function ExploreMap({ shops }: { shops: MapShop[] }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const onState = useCallback((next: "ready" | "failed") => setState(next), [])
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
        <MapBoundary onFail={() => setState("failed")}>
          <AtlasMap shops={shops} onState={onState} />
        </MapBoundary>
      )}
    </div>
  )
}
