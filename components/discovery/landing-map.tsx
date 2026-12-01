"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useState } from "react"

import { MapSlot } from "@/components/discovery/map-slot"
import type { Country } from "@/lib/countries"
import { boxKm2, CITY_LEVEL_SHARE, exploreHref, type Box } from "@/lib/discovery/query"
import { format } from "@/lib/message-format"
import { inHome, landingFraming } from "@/lib/map/home"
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

const LISTED = 5
const WIDE = "(min-width: 1024px)"

/** In the view, as Explore counts one: a city-level shop only while a quarter of its place is in view (D-028). */
const inView = (shop: MapShop, view: Box) => {
  const [west, south, east, north] = view
  return (
    shop.lng >= west &&
    shop.lng <= east &&
    shop.lat >= south &&
    shop.lat <= north &&
    (shop.placeKm2 === null || boxKm2(view) >= CITY_LEVEL_SHARE * shop.placeKm2)
  )
}

export function LandingMap({
  shops,
  published,
  demo,
}: {
  shops: MapShop[]
  published: Country[]
  demo: boolean
}) {
  const router = useRouter()
  // The view the visitor moved to (null: the first framing).
  const [view, setView] = useState<Box | null>(null)
  // All of Belgium from 1024 px; a phone's small map frames the shops instead, while they are all in Belgium's
  // neighbourhood (geo-expansion ticket 18). Read once: the map starts with it.
  const [framing] = useState(() =>
    typeof window === "undefined"
      ? undefined
      : landingFraming(shops, window.matchMedia(WIDE).matches),
  )
  const onMove = useCallback((next: Box) => {
    setView(next)
    return false
  }, [])
  // In the first framing: the neighbourhood's markers; a shop beyond it is not in this view.
  const seen = view ? shops.filter((s) => inView(s, view)) : shops.filter(inHome)
  return (
    // 336 px: the panel's w-72 and left-4, and 32 px of air (xl and up, where the panel shows).
    // Not in the landscape panel (a short screen however wide): the panel lists the shops there, and globals.css covers
    // the map beside it (ticket 103).
    <MapSlot
      count={shops.length}
      className="xl:[--map-cover-left:336px] land:[--map-cover-left:0px]"
    >
      {({ onState }) => (
        <>
          <AtlasMap
            shops={shops}
            published={published}
            view={framing}
            onState={onState}
            onMove={onMove}
            // Ticket 27: into Explore, around the visitor (a rounded view).
            onLocate={(box) => router.push(exploreHref({ bbox: box, near: true }))}
          />
          <section
            aria-labelledby="in-view-title"
            className={cn(
              panel,
              "absolute top-4 left-4 z-10 hidden max-h-[calc(100%-4rem)] w-72 overflow-y-auto p-4 xl:block land:hidden",
            )}
          >
            <h2 id="in-view-title" className={cardTitle}>
              {l.inView}
            </h2>
            <p className="mt-1 t-label text-muted-foreground">
              {[
                format(
                  seen.length === 1 ? messages.explore.inViewOne : messages.explore.inViewMany,
                  {
                    n: seen.length,
                  },
                ),
                demo ? l.demo : null,
              ]
                .filter(Boolean)
                .join(" · ")}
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
            {seen.length > LISTED ? (
              <Link
                href="/explore"
                className="mt-3 inline-flex min-h-11 items-center font-semibold"
              >
                {format(messages.explore.showAll, { n: seen.length })}
              </Link>
            ) : null}
          </section>
        </>
      )}
    </MapSlot>
  )
}
