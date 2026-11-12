"use client"

import dynamic from "next/dynamic"
import { useCallback, useState } from "react"

import { MapBoundary } from "@/components/discovery/map-boundary"
import type { MapShop } from "@/lib/map/shops"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"
import exploreMessages from "@/messages/en/explore.json"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages }

// Ticket 23: the landing's live preview of the atlas, the map leaf of ticket 11 over the static plate the page renders.
// MapLibre loads only here, on demand; loading and failure say so and the plate stays (COMPONENT-STATES §3). Moving
// it explores here; "Explore the map" (the page's link) opens /explore.
const t = messages.explore.map

const AtlasMap = dynamic(() => import("./atlas-map").then((mod) => mod.AtlasMap), { ssr: false })

export function LandingMap({ shops }: { shops: MapShop[] }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const onState = useCallback((next: "ready" | "failed") => setState(next), [])
  return (
    <div className="atlas-map absolute inset-0" data-state={state}>
      <p role="status" className="sr-only">
        {state === "loading"
          ? t.loading
          : state === "ready"
            ? shops.length === 1
              ? t.readyOne
              : t.ready.replace("{n}", String(shops.length))
            : t.unavailableTitle}
      </p>
      {state === "loading" ? <p className="map-credit">{t.attribution}</p> : null}
      {state === "failed" ? (
        <div className={cn(panel, "absolute inset-x-4 top-4 z-10 p-4 text-(length:--fs-small)")}>
          <p className="font-medium">{t.unavailableTitle}</p>
          <p className="mt-2 t-caption">{t.attribution}</p>
        </div>
      ) : (
        <MapBoundary onFail={() => setState("failed")}>
          <AtlasMap shops={shops} onState={onState} />
        </MapBoundary>
      )}
    </div>
  )
}
