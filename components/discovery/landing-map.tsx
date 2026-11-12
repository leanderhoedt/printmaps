"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useCallback, useState } from "react"

import { MapSlot } from "@/components/discovery/map-slot"
import type { Box } from "@/lib/discovery/query"
import type { MapShop } from "@/lib/map/shops"
import { cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"
import exploreMessages from "@/messages/en/explore.json"
import landingMessages from "@/messages/en/landing.json"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages, landing: landingMessages }

// Ticket 23: the landing's live preview of the atlas, the map leaf of ticket 11 over the static plate the page renders,
// framing Belgium (the plate's caption), in the shared map slot (loading and failure states). From 1280 px "In this
// view" lists the shops the visitor can see, as the map moves (D-025); the map frames its markers beside that panel
// (`--map-cover-left`, read by the map). The landing never follows the map into a link.
const l = messages.landing

const AtlasMap = dynamic(() => import("./atlas-map").then((mod) => mod.AtlasMap), { ssr: false })

/** Belgium, as the static plate draws it (lib/map/atlas-style.ts MAP_VIEW). */
const BELGIUM: Box = [2.45, 49.45, 6.5, 51.56]
const LISTED = 5

const within = (shop: MapShop, [west, south, east, north]: Box) =>
  shop.lng >= west && shop.lng <= east && shop.lat >= south && shop.lat <= north

export function LandingMap({ shops }: { shops: MapShop[] }) {
  // The view the visitor moved to (null: the first framing, every marker in it).
  const [view, setView] = useState<Box | null>(null)
  const onMove = useCallback((next: Box | null) => {
    setView(next)
    return false
  }, [])
  const seen = view ? shops.filter((s) => within(s, view)) : shops
  return (
    <MapSlot shops={shops.length} className="xl:[--map-cover-left:336px]">
      {({ onState }) => (
        <>
          <AtlasMap shops={shops} view={BELGIUM} onState={onState} onMove={onMove} />
          <section
            aria-labelledby="in-view-title"
            className={cn(
              panel,
              "absolute top-4 left-4 z-10 hidden max-h-[calc(100%-4rem)] w-72 overflow-y-auto p-4 xl:block",
            )}
          >
            <h2 id="in-view-title" className={cardTitle}>
              {l.inView}
            </h2>
            <p className="mt-1 t-label text-muted-foreground">
              {(seen.length === 1
                ? messages.explore.inViewOne
                : messages.explore.inViewMany
              ).replace("{n}", String(seen.length))}
            </p>
            <ol className="mt-3 grid gap-2">
              {seen.slice(0, LISTED).map((shop) => (
                <li key={shop.id} className="border-t border-line pt-2">
                  <Link href={`/shops/${shop.slug}`} className="grid gap-0.5 no-underline">
                    <span className="flex items-baseline gap-2 font-semibold">
                      <span className="t-label text-muted-foreground">
                        {String(shop.position).padStart(2, "0")}
                      </span>
                      {shop.name}
                    </span>
                    <span className="text-(length:--fs-small) text-muted-foreground">
                      {[shop.place, ...shop.capabilities].join(" · ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </MapSlot>
  )
}
