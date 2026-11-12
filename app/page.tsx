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
import { countLine } from "@/lib/landing-count"
import { mapShops } from "@/lib/map/shops"
import { around, format, messages } from "@/lib/messages"
import { chipLink } from "@/lib/field-control"
import { underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 23 (FR-001, FR-003, FR-030; COPY §3; the D-025 landing): the promise, the place and the maker within three
// seconds; a search into Explore; processes and places to start with; the count of published listings, or the line
// for none; and a live preview of the atlas over its static plate. The hero is static (the headline is the LCP); what
// the atlas holds streams in. Ticket 35 turns phones map-first; until then they stack the hero over the plate.

const l = messages.landing

// Read on every request, as /explore (ADR-0007: public lists are uncached), and rendered before the page is sent.
export const instant = false

export const metadata: Metadata = {
  title: { absolute: messages.og.homeTitle },
  description: l.subhead,
  alternates: { canonical: "/" },
  openGraph: { title: messages.og.homeTitle, description: l.subhead },
}

/** Popular processes, places and the count line, from published listings only (lib/landing.ts). */
async function AtlasFacts() {
  const facts = await landingFacts(await getFacetOptions())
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
                    <span aria-hidden="true">{p.shops}</span>
                    <span className="sr-only">
                      {format(p.shops === 1 ? l.shopsOne : l.shopsMany, { n: p.shops })}
                    </span>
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
                  className="inline-flex min-h-11 items-baseline gap-1 font-semibold no-underline"
                >
                  <span className={underlineLink}>{c.name}</span>
                  <span className="t-caption text-muted-foreground">
                    <span aria-hidden="true">{c.shops}</span>
                    <span className="sr-only">
                      {format(c.shops === 1 ? l.shopsOne : l.shopsMany, { n: c.shops })}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-8 border-t border-line pt-4 t-label text-muted-foreground">
        {countLine(facts)}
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
      className="grid flex-1 [grid-template-areas:'top'_'plate'_'bottom'_'how'] lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr_auto] lg:[grid-template-areas:'top_plate'_'bottom_plate'_'how_how']"
    >
      <section
        aria-labelledby="landing-title"
        className={cn(column, "relative pt-8 [grid-area:top] md:pt-12 lg:pt-10")}
      >
        <ContourField seed="landing" />
        <div className="relative max-w-reading">
          {/* A container for the headline only: its width caps the size (t-h1-fit), and nothing else is contained, so
          the search's suggestions overlay what follows. */}
          <div className="@container">
            <p className="flex items-start gap-2 t-label">
              <span aria-hidden="true" className="mt-0.5 size-2.5 shrink-0 bg-primary" />
              {l.eyebrow}
            </p>
            <h1 id="landing-title" className="t-h1 t-h1-fit mt-4">
              {l.title}
            </h1>
          </div>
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
          caption={
            <span className="flex flex-wrap items-center justify-between gap-3">
              <span className="t-label text-muted-foreground">{l.plateCaption}</span>
              {/* Under the plate, so it never covers a marker (COMPONENT-STATES §3). */}
              <Button asChild variant="secondary">
                <Link href="/explore">
                  {l.mapCta}
                  <ArrowRightIcon aria-hidden="true" />
                </Link>
              </Button>
            </span>
          }
          className="h-[min(26rem,80dvh)] md:h-[min(34rem,80dvh)] lg:sticky lg:top-24 lg:h-[calc(100dvh-12rem)] lg:min-h-[34rem]"
        >
          {/* The static plate: shown at once, kept if the live map never loads. */}
          <AtlasPlate />
          <Suspense fallback={null}>
            <AtlasPreview />
          </Suspense>
        </PlateFrame>
      </section>
      <div className={cn(column, "pb-10 [grid-area:bottom]")}>
        <div className="max-w-reading">
          {/* Rendered with the page, not streamed: without JavaScript a streamed part never appears (FR-045). */}
          <AtlasFacts />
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
      {/* The D-025 landing's closing band: how discovery works, and the way in for shops. */}
      <section aria-labelledby="how-title" className="page-container mt-12 [grid-area:how]">
        <div className="section-head">
          <h2 id="how-title" className="t-h2">
            {l.howTitle}
          </h2>
          <p className="mt-3 max-w-reading">{l.howLede}</p>
          <ul className="mt-8 grid gap-8 md:grid-cols-3">
            {l.how.map((item, i) => (
              <li key={item.title} className="grid content-start gap-2">
                <h3 className="t-h3">{item.title}</h3>
                <p>
                  {item.body}
                  {i === l.how.length - 1 ? (
                    <>
                      {" "}
                      <Link href="/add-shop" className={underlineLink}>
                        {l.addShop}
                      </Link>
                      {" · "}
                      <Link href="/login" className={underlineLink}>
                        {l.owners}
                      </Link>
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  )
}
