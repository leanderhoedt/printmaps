import { ArrowRightIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { ContourField } from "@/components/brand/contour-field"
import { MakerName } from "@/components/brand/site-chrome"
import { AtlasPlate } from "@/components/discovery/atlas-plate"
import { LandingMap } from "@/components/discovery/landing-map"
import { PlateFrame } from "@/components/discovery/plate-frame"
import { SearchForm } from "@/components/discovery/search-form"
import { Button } from "@/components/ui/button"
import { getFacetOptions } from "@/lib/discovery/facets"
import { searchFor } from "@/lib/discovery/query"
import { searchShops } from "@/lib/discovery/search"
import { landingFacts } from "@/lib/landing"
import { mapShops } from "@/lib/map/shops"
import { around, format, messages } from "@/lib/messages"
import { formatDate } from "@/lib/shops/capability-labels"
import { chipLink, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 23 (FR-001, FR-003, FR-030; COPY §3; the D-025 landing): the promise, the place and the maker within three
// seconds; a search into Explore; processes and places to start with; the count of published listings, or the line
// for none; and a live preview of the atlas over its static plate. The hero is static (the headline is the LCP); what
// the atlas holds streams in. Ticket 35 turns phones map-first; until then they stack the hero over the plate.

const l = messages.landing

export const metadata: Metadata = {
  title: { absolute: messages.og.homeTitle },
  description: l.subhead,
  alternates: { canonical: "/" },
  openGraph: { title: messages.og.homeTitle, description: l.subhead },
}

/** Popular processes, places and the count line, from published listings only (lib/landing.ts). */
async function AtlasFacts() {
  const facts = await landingFacts(await getFacetOptions())
  const line = [
    format(facts.total === 1 ? l.countOne : l.count, { n: facts.total, region: l.region }),
    facts.demo ? l.demo : null,
    facts.lastUpdated ? format(l.updated, { date: formatDate(facts.lastUpdated) }) : null,
  ]
  return (
    <>
      {facts.processes.length ? (
        <div className="mt-8 grid gap-3">
          <p id="chips-label" className="t-label text-muted-foreground">
            {l.chipsLabel}
          </p>
          <ul aria-labelledby="chips-label" className="flex flex-wrap gap-2">
            {facts.processes.map((p) => (
              <li key={p.id}>
                <Link href={`/explore?process=${p.id}`} className={chipLink}>
                  {p.label}
                  <span className="t-caption text-muted-foreground">
                    {p.shops}
                    <span className="sr-only">{p.shops === 1 ? l.shop : l.shops}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {facts.cities.length ? (
        <div className="mt-6 grid gap-2">
          <p id="cities-label" className="t-label text-muted-foreground">
            {l.citiesLabel}
          </p>
          <ul aria-labelledby="cities-label" className="flex flex-wrap gap-x-5 gap-y-1">
            {facts.cities.map((c) => (
              <li key={c.href}>
                <Link
                  href={c.href}
                  className="inline-flex min-h-11 items-baseline gap-1 t-h3 no-underline"
                >
                  <span className={underlineLink}>{c.name}</span>
                  <span className="t-caption text-muted-foreground">
                    {c.shops}
                    <span className="sr-only">{c.shops === 1 ? l.shop : l.shops}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-8 border-t border-line pt-4 t-label text-muted-foreground">
        {facts.total ? line.filter(Boolean).join(" · ") : l.countEmpty}
      </p>
    </>
  )
}

/** The live map's shops: the first page of Explore's default search, as its markers (privacy-safe positions). */
async function AtlasPreview() {
  const { shops, from } = await searchShops(searchFor({}, await getFacetOptions()))
  return <LandingMap shops={mapShops(shops, from)} />
}

export default function Home() {
  const [before, after] = around(l.attribution, "maker")
  // One column (the hero, the map, then where to start), as the D-025 phone design orders them; two from lg, the map
  // beside both halves of the hero.
  const column = "border-line px-(--margin) lg:border-r"
  return (
    <main
      id="main"
      className="grid flex-1 [grid-template-areas:'top'_'plate'_'bottom'] lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:[grid-template-areas:'top_plate'_'bottom_plate']"
    >
      <section
        aria-labelledby="landing-title"
        className={cn(
          column,
          "@container relative overflow-hidden pt-8 [grid-area:top] md:pt-12 lg:pt-10",
        )}
      >
        <ContourField seed="landing" />
        <div className="relative max-w-reading">
          <p className="flex items-start gap-2 t-label">
            <span aria-hidden="true" className="mt-0.5 size-2.5 shrink-0 bg-primary" />
            {l.eyebrow}
          </p>
          {/* The column's width caps the headline (the D-025 prototype's min(--fs-h1, 10.4cqi)): three lines, not six. */}
          <h1
            id="landing-title"
            className="t-h1 mt-4"
            style={{ fontSize: "min(var(--fs-h1), 10.4cqi)" }}
          >
            {l.title}
          </h1>
          <p className="t-lede mt-5">{l.subhead}</p>
          <SearchForm
            value=""
            className="mt-6"
            landing={{ label: l.searchLabel, placeholder: l.placeholder, submit: l.submit }}
            aside={<p className="t-caption max-w-60 text-muted-foreground">{l.reassurance}</p>}
          />
        </div>
      </section>
      <section aria-label={l.mapLabel} className="px-(--margin) py-6 [grid-area:plate] lg:py-10">
        <PlateFrame
          caption={`${l.plateCaption} · ${messages.explore.map.attribution}`}
          className="h-[min(26rem,80dvh)] md:h-[min(34rem,80dvh)] lg:sticky lg:top-24 lg:h-[calc(100dvh-9rem)] lg:min-h-[36rem]"
        >
          {/* The static plate: shown at once, kept if the live map never loads. */}
          <AtlasPlate />
          <Suspense fallback={null}>
            <AtlasPreview />
          </Suspense>
          {/* Centred, clear of the map's scale (bottom left) and its controls (bottom right on phones). */}
          <Button
            asChild
            variant="secondary"
            className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2"
          >
            <Link href="/explore">
              {l.mapCta}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </Button>
        </PlateFrame>
      </section>
      <div className={cn(column, "pb-10 [grid-area:bottom]")}>
        <div className="max-w-reading">
          <Suspense fallback={<p className="mt-8 border-t border-line pt-4 t-label">&nbsp;</p>}>
            <AtlasFacts />
          </Suspense>
          <p className="mt-3 text-(length:--fs-small)">
            {l.coverage}{" "}
            <Link href="/add-shop" className={underlineLink}>
              {l.addShop}
            </Link>
          </p>
          <p className="mt-3 t-caption text-muted-foreground">
            {before}
            <MakerName />
            {after}
          </p>
        </div>
      </div>
    </main>
  )
}
