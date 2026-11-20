"use client"

import { useCallback, useState, type ReactNode } from "react"

import { MapBoundary } from "@/components/discovery/map-boundary"
import { format } from "@/lib/message-format"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"
import exploreMessages from "@/messages/en/explore.json"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages }
const t = messages.explore.map

/**
 * Where a live map loads over the static plate the page renders (COMPONENT-STATES §3 "Map loading", "Map unavailable";
 * ticket 11): it announces loading, ready (with how many shops) and failure; it shows the plate's credit while loading
 * and the failure panel if the library, WebGL or its chunk fails, so the plate stays. `children` draws the map and its
 * own controls once given `onState`; `unavailableBody` says what still works without it.
 */
export function MapSlot({
  count,
  unavailableBody,
  className,
  children,
}: {
  /** How many shops the map shows, for the ready announcement. */
  count: number
  unavailableBody?: string
  className?: string
  children: (map: { onState: (state: "ready" | "failed") => void; ready: boolean }) => ReactNode
}) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading")
  const onState = useCallback((next: "ready" | "failed") => setState(next), [])
  return (
    <div className={cn("atlas-map absolute inset-0", className)} data-state={state}>
      <p role="status" className="sr-only">
        {state === "loading"
          ? t.loading
          : state === "ready"
            ? count === 1
              ? t.readyOne
              : format(t.ready, { n: count })
            : [t.unavailableTitle, unavailableBody].filter(Boolean).join(" ")}
      </p>
      {/* The plate's credit while the live map loads (ticket 18: attribution in every state); then the map's own. */}
      {state === "loading" ? <p className="map-credit">{t.attribution}</p> : null}
      {state === "failed" ? (
        <div
          data-map-unavailable
          className={cn(panel, "absolute inset-x-4 top-4 z-10 p-4 text-(length:--fs-small)")}
        >
          <p className="font-medium">{t.unavailableTitle}</p>
          {unavailableBody ? <p className="text-muted-foreground">{unavailableBody}</p> : null}
          <p className="mt-2 t-caption">{t.attribution}</p>
        </div>
      ) : (
        <MapBoundary onFail={() => setState("failed")}>
          {children({ onState, ready: state === "ready" })}
        </MapBoundary>
      )}
    </div>
  )
}
