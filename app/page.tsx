import { ArrowRightIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { cache } from "react"

import { ContourField } from "@/components/brand/contour-field"
import { MakerName } from "@/components/brand/site-chrome"
import { AtlasPlate } from "@/components/discovery/atlas-plate"
import { ShellFilters } from "@/components/discovery/filter-form"
import { LandingMap } from "@/components/discovery/landing-map"
import { NoResults } from "@/components/discovery/no-results"
import { PlateFrame } from "@/components/discovery/plate-frame"
import { ResultsShell } from "@/components/discovery/results-shell"
import { ShopCard } from "@/components/discovery/shop-card"
import { SearchForm } from "@/components/discovery/search-form"
import { Button } from "@/components/ui/button"
import { publishedCountries } from "@/lib/countries"
import { publicDb } from "@/lib/db/pool"
import { getFacetOptions } from "@/lib/discovery/facets"
import { searchFor } from "@/lib/discovery/query"
import { searchShops } from "@/lib/discovery/search"
import { landingFacts } from "@/lib/landing"
import { countLine } from "@/lib/landing-count"
import { landingNoScript } from "@/lib/map/shell"
import { mapShops } from "@/lib/map/shops"
import { around, format, messages } from "@/lib/messages"
import { chipLink } from "@/lib/field-control"
import { underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 23 (FR-001, FR-003, FR-030; COPY §3; the D-025 landing): the promise, the place and the maker within three
// seconds; a search into Explore; processes and places to start with; the count of published listings, or the line
// for none; and a live preview of the atlas over its static plate. Everything is rendered before the page is sent, so
// it all works without JavaScript (FR-045). Ticket 35 (D-026, D-031): phones open map-first in Explore's shells, the
// compact headline and the search (with Filters) above the live map and its results sheet (portrait), or heading the
// side panel (landscape); the rest of the landing follows below; from md (not landscape) the layout is ticket 23's.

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

/** The first page of Explore's default search, read once per request for the map, the count and the cards. */
const firstPage = cache(async () => searchShops(searchFor({}, await getFacetOptions())))

type FirstPage = Awaited<ReturnType<typeof firstPage>>

/** Ticket 35: the phone shells' head, the count (a status, as on Explore). */
function ShellCount({ total, demo }: Pick<FirstPage, "total" | "demo">) {
  const e = messages.explore
  return (
    <>
      {/* The heading the cards' h3s follow (as Explore's results). */}
      <h2 className="sr-only">{e.resultsLabel}</h2>
      <p role="status" className="t-label">
        {total === 1 ? e.countOne : format(e.countMany, { n: total })}
        {demo ? ` · ${e.demo}` : null}
      </p>
    </>
  )
}

/**
 * Ticket 35: the phone shells' list, the same shops as the map's markers (so a tapped marker finds its card); past the
 * first page, the way to all of them in Explore; with none, the empty state (§3a "States").
 */
function ShellCards({ shops, from, total }: Pick<FirstPage, "shops" | "from" | "total">) {
  if (!total) return <NoResults />
  return (
    <div className="grid content-start gap-4">
      <ol data-results start={from} className="grid content-start gap-4 land:gap-2">
        {shops.map((shop, i) => (
          <ShopCard key={shop.id} shop={shop} position={from + i} />
        ))}
      </ol>
      {total > shops.length ? (
        <Button asChild variant="secondary" className="justify-self-start">
          <Link href="/explore">
            {format(messages.explore.showAll, { n: total })}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
    </div>
  )
}

export default async function Home() {
  // Before anything is sent, as AtlasFacts below: without JavaScript a streamed part never appears (FR-045).
  const [page, facets, published] = await Promise.all([
    firstPage(),
    getFacetOptions(),
    publishedCountries(publicDb()),
  ])
  const [before, after] = around(l.attribution, "maker")
  // One column (the hero, the map, then where to start), as the D-025 phone design orders them; two from lg, the map
  // beside both halves of the hero.
  const column = "border-line px-(--margin) lg:border-r"
  return (
    // The shell below always has its map: the landscape panel is drawn from the main (globals.css).
    <main
      id="main"
      data-has-map=""
      className="landing-main grid flex-1 [grid-template-areas:'top'_'plate'_'bottom'_'how'] lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr_auto] lg:[grid-template-areas:'top_plate'_'bottom_plate'_'how_how']"
    >
      <section
        aria-labelledby="landing-title"
        data-landing-hero
        className={cn(
          column,
          "relative pt-8 [grid-area:top] md:pt-12 lg:pt-10 sheet:pt-2 sheet:pb-2",
        )}
      >
        {/* The prototype hides the contour in the phone shells (it would run under the map and the content below). */}
        <div className="sheet:hidden land:hidden">
          <ContourField seed="landing" />
        </div>
        {/* Landscape phones: the search row heads the side panel, the compact headline under it (globals.css). */}
        <div data-shell-search className="relative max-w-reading land:flex land:flex-col">
          {/* A container for the headline only: its width caps the size (t-h1-fit), and nothing else is contained, so
          the search's suggestions overlay what follows. */}
          <div className="@container">
            <p className="flex items-start gap-2 t-label sheet:hidden land:hidden">
              <span aria-hidden="true" className="mt-0.5 size-2.5 shrink-0 bg-primary" />
              {l.eyebrow}
            </p>
            <h1
              id="landing-title"
              className="t-h1 t-h1-fit mt-4 sheet:mt-0 sheet:t-h3 land:mt-1 land:t-h1-land"
            >
              {l.title}
            </h1>
          </div>
          <p className="t-lede mt-5 sheet:hidden land:hidden">{l.subhead}</p>
          <SearchForm
            value=""
            className="mt-6 sheet:mt-2 land:order-first land:mt-0"
            landing={{ label: l.searchLabel, placeholder: l.placeholder, submit: l.submit }}
            aside={
              <>
                <p className="t-caption max-w-60 text-muted-foreground sheet:hidden land:hidden">
                  {l.reassurance}
                </p>
                {/* §3a: in the shells search and Filters share one row (the process links stay below). */}
                <ShellFilters facets={facets} total={page.total} />
              </>
            }
          />
        </div>
      </section>
      <section
        aria-label={l.mapLabel}
        data-landing-map
        className="px-(--margin) py-6 [grid-area:plate] lg:py-10 sheet:py-0"
      >
        <noscript>
          <style>{landingNoScript}</style>
        </noscript>
        <ResultsShell
          layout="landing"
          query={{}}
          head={<ShellCount total={page.total} demo={page.demo} />}
          list={<ShellCards shops={page.shops} from={page.from} total={page.total} />}
          map={
            <PlateFrame
              caption={l.plateCaption}
              action={
                // Under the plate, so it never covers a marker (COMPONENT-STATES §3).
                <Button asChild variant="secondary">
                  <Link href="/explore">
                    {l.mapCta}
                    <ArrowRightIcon aria-hidden="true" />
                  </Link>
                </Button>
              }
              className="h-[min(26rem,80dvh)] md:h-[min(34rem,80dvh)] lg:sticky lg:top-24 lg:h-[calc(100dvh-12rem)] lg:min-h-[34rem] sheet:absolute sheet:inset-0 sheet:h-auto"
            >
              {/* The static plate: shown at once, kept if the live map never loads. */}
              <AtlasPlate />
              <LandingMap
                shops={mapShops(page.shops, page.from)}
                published={published}
                demo={page.demo}
              />
            </PlateFrame>
          }
        />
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
            {l.how.map((item) => (
              <li key={item.title} className="grid content-start gap-2">
                <h3 className="t-h3">{item.title}</h3>
                <p>
                  {item.body}
                  {item.links ? (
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
