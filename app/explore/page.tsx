import { XIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { cache } from "react"

import { AtlasPlate } from "@/components/discovery/atlas-plate"
import { EmptyPanel } from "@/components/discovery/empty-panel"
import { ExploreMap } from "@/components/discovery/explore-map"
import { NoResults } from "@/components/discovery/no-results"
import {
  MorePages,
  NotOnMap,
  ResultPages,
  ShownCards,
  ShownRange,
} from "@/components/discovery/result-pages"
import { ResultsShell } from "@/components/discovery/results-shell"
import { SearchForm } from "@/components/discovery/search-form"
import { ShopCard } from "@/components/discovery/shop-card"
import { FilterForm } from "@/components/discovery/filter-form"
import { SortForm } from "@/components/discovery/sort-form"
import { Button } from "@/components/ui/button"
import {
  anchorUnit,
  exploreHref,
  FILTER_KEYS,
  filterIds,
  formatDistance,
  inUnit,
  parseQuery,
  boxWidthKm,
  scaleBox,
  scopesFor,
  searchFor,
  serializeQuery,
  zoomToInclude,
} from "@/lib/discovery/query"
import { getFacetOptions } from "@/lib/discovery/facets"
import { mileCountries, publishedCountries, viewCountry } from "@/lib/countries"
import { exploreRobots, NOT_FOR_INDEX } from "@/lib/seo"
import { publicDb } from "@/lib/db/pool"
import { withPlaces, type Named } from "@/lib/gazetteer"
import { labelOf } from "@/lib/places"
import { placePoint, scopeSteps, searchShops, viewCityLevel } from "@/lib/discovery/search"
import { ActivityBeacon } from "@/components/activity/activity-beacon"
import { PHONE, RESULTS_LIST } from "@/lib/map/shell"
import { mapShops } from "@/lib/map/shops"
import { around, format, messages } from "@/lib/messages"
import { appliedPill, band, mapFrame, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 08 (FR-006, FR-008, FR-010, FR-011, FR-032; TEST-SEAMS S1, J4): the Explore list. The URL is the whole state,
// and the page renders completely on the server, so it works without JavaScript: a blocking route, not a streamed one
// (a streamed result would stay hidden without JavaScript).
export const instant = false

const m = messages.explore

// Equal searches share one canonical link (?place=ghent), whatever was typed: a place name in any language or a postal
// code. A redirect cannot do it here: the shell has streamed, so without JavaScript it would never arrive.
type Params = Awaited<PageProps<"/explore">["searchParams"]>

/** Frozen through: the metadata and the page read the same parse, so neither can change it for the other. */
const frozen = <T,>(value: T): T => {
  if (value && typeof value === "object") {
    for (const inner of Object.values(value)) frozen(inner)
    Object.freeze(value)
  }
  return value
}

/**
 * The link as one string, and back: React `cache` matches a string by value, while the metadata and the page do not
 * always receive the same params object (measured: 3 lookups per request keyed by the object, 2 by the string).
 */
const linkKey = (params: Params) => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params))
    for (const one of [value ?? []].flat()) search.append(key, one)
  return search.toString()
}
const linkParams = (key: string) => {
  const params: Params = Object.create(null) // "__proto__" stays a parameter, as on /api/shops
  for (const [name, value] of new URLSearchParams(key)) {
    const seen = params[name]
    params[name] = seen === undefined ? value : [seen, value].flat()
  }
  return params
}

/**
 * The link as the metadata and the page read it: one place lookup per request (React `cache`; ticket 02). A failed
 * lookup fails both. Callers start the facet read before they await the link, as before ticket 02, so the build's
 * prerender still fills its cache (the error page without a database needs it).
 */
const readLink = cache(async (key: string) => {
  const params = linkParams(key)
  const facets = await getFacetOptions()
  const miles = await mileCountries(publicDb()) // ticket 12: the scope steps a searched place offers
  const { value, place } = await withPlaces(publicDb(), (places) =>
    parseQuery(params, places, facets, miles),
  )
  return { parsed: frozen(value), placeOf: place, facets, miles }
})

export async function generateMetadata({ searchParams }: PageProps<"/explore">): Promise<Metadata> {
  // Places are read live (ticket 02). Without the database the page shows the error page: it keeps its title, and
  // has no canonical and is not for search engines.
  const [params] = await Promise.all([searchParams, getFacetOptions()])
  const read = await readLink(linkKey(params)).catch(() => null)
  if (!read) return { robots: NOT_FOR_INDEX, title: m.eyebrow, description: m.lede }
  const { parsed } = read
  // The view, the selection and the page are presentation, not the search (ticket 91: a page's canonical is its search).
  const canonical = exploreHref({
    ...parsed.query,
    view: undefined,
    select: undefined,
    cursor: undefined,
  })
  // Ticket 30: only the plain /explore is for search engines; a later page is followed, not indexed.
  const robots = parsed.query.cursor ? NOT_FOR_INDEX : exploreRobots(canonical)
  return {
    ...(robots && { robots }),
    title: m.eyebrow,
    description: m.lede,
    alternates: { canonical },
  }
}

const placeNotice = (template: string, place: string) => around(template, "place").join(place)

/**
 * "… Did you mean Paris, Île-de-France, France; Paris, Texas, United States?": up to five places the input could mean,
 * most populous first, each a link to its search, labelled with where it is (ticket 03).
 */
function PlaceSuggestions({
  lead,
  slugs,
  placeOf,
}: {
  lead: string
  slugs: string[]
  placeOf: Named
}) {
  return (
    <p>
      {lead}{" "}
      {slugs.slice(0, 5).map((slug, i) => (
        <span key={slug}>
          {i ? messages.lists.placeSeparator : ""}
          <Link href={exploreHref({ place: slug })} className="font-medium">
            {labelOf(slug, { place: placeOf })}
          </Link>
        </span>
      ))}
      ?
    </p>
  )
}

/** Without JavaScript there is no live map: phones get the plain list instead of the shell (ticket 28). */
const NO_SCRIPT_SHELL = `@media ${PHONE} {
  .results-shell { height: auto; overflow: visible; margin-inline: 0; }
  .results-shell [role="region"] { display: none; }
  .results-shell [data-sheet] { position: static; height: auto; border: 0; box-shadow: none; }
  .results-shell #${RESULTS_LIST} { overflow: visible; }
}`

export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const [params] = await Promise.all([searchParams, getFacetOptions()])
  const { parsed: link, placeOf, facets, miles } = await readLink(linkKey(params))
  // Ticket 28: the view is the phone shell's, not the search's. Links are built without it (the shell keeps the link's
  // view up to date, and the visit's memory carries it to the next search, R-103), so no link brings back an old one.
  const shownAs = link.query.view
  // Ticket 18 (FR-008, K-11): likewise the selection, which the map reads from the link itself and applies only to a
  // shop on the map: the server never uses it, so a suppressed, unknown or elsewhere-listed id makes the same page.
  const parsed = { ...link, query: { ...link.query, view: undefined, select: undefined } }
  const anchor = parsed.query.place ? placeOf(parsed.query.place) : undefined
  const search = searchFor(parsed.query, facets)
  // Ticket 13: the filters as applied pills, each with a link that removes it; the rest of the search stays.
  const { place, q, match, within, sort, pageSize, bbox, near } = parsed.query
  // The text and the view stay (tickets 12, 20), and a near-me view stays one (ticket 27).
  const unfiltered = {
    place,
    q,
    match,
    within,
    sort,
    pageSize,
    bbox,
    wide: parsed.query.wide,
    near,
  }
  const pills = [
    ...FILTER_KEYS.flatMap((key) =>
      (parsed.query[key] ?? []).map((id) => ({
        label: filterIds(facets, key).find((o) => o.id === id)?.label ?? id,
        href: exploreHref({
          ...parsed.query,
          [key]: parsed.query[key]!.filter((v) => v !== id),
          cursor: undefined,
        }),
      })),
    ),
    ...(parsed.query.inHouse
      ? [
          {
            label: m.filters.inHouse,
            href: exploreHref({ ...parsed.query, inHouse: undefined, cursor: undefined }),
          },
        ]
      : []),
    ...(parsed.query.trade
      ? [
          {
            label: m.filters.trade,
            href: exploreHref({ ...parsed.query, trade: undefined, cursor: undefined }),
          },
        ]
      : []),
  ]
  const view = parsed.query.bbox
  // Geo-expansion ticket 18: a view too wide to search lists nothing (searchShops asks nothing); a note stands for it.
  const wide = parsed.query.wide
  // Ticket 12 (ADR-0012 §8): distances read in the anchor's unit, the searched place's country, else the country of the
  // view's centre, else km. Only the display and the selected radius change.
  const unit = anchorUnit(
    miles,
    anchor?.country,
    view && !anchor && miles.size ? await viewCountry(publicDb(), view) : null,
  )
  const scopes = scopesFor(unit)
  const [{ shops, total, from, next: nextPage, demo }, steps, leftOut, published] =
    await Promise.all([
      searchShops(search),
      anchor && !view && !wide ? scopeSteps(anchor.slug, search, unit) : null,
      viewCityLevel(search),
      publishedCountries(publicDb()),
    ])
  // Ticket 20: with results following the map, the view is the scope; an empty view says how many match without it.
  const withoutView = { ...parsed.query, bbox: undefined, wide: undefined, cursor: undefined }
  const everyMatch =
    view && !shops.length
      ? (await searchShops({ ...searchFor(withoutView, facets), pageSize: 1 })).total
      : 0
  const scope = anchor && !view && !wide ? (parsed.query.within ?? scopes[0]!) : null
  // Ticket 89 (D-045): a place search covers the place and nearby; the visitor widens it to the next step that adds
  // shops (a step that reaches no one more is skipped).
  const step = anchor && scope !== null && scope !== "all" ? scope : null
  const count = wide
    ? m.wideView
    : view
      ? (total === 1 ? m.inViewOne : m.inViewMany).replace("{n}", String(total))
      : step !== null
        ? (total === 1 ? m.scopeCountOne : m.scopeCountMany)
            .replace("{n}", String(total))
            .replace("{distance}", `${step} ${unit}`)
            .replace("{place}", anchor!.name_en)
        : q
          ? (total === 1 ? m.textCountOne : m.textCountMany)
              .replace("{n}", String(total))
              .replace("{q}", q)
          : (total === 1 ? m.countOne : m.countMany).replace("{n}", String(total))
  const everywhere = steps?.find((s) => s.scope === "all")?.total ?? total
  const markers = mapShops(shops, from)
  const next =
    step === null
      ? undefined
      : steps?.find((s) => scopes.indexOf(s.scope) > scopes.indexOf(step) && s.total > total)
  const widen = next
    ? {
        href: exploreHref({ ...parsed.query, within: next.scope, cursor: undefined }), // a wider scope starts over
        label:
          next.scope === "all"
            ? next.total === 1
              ? m.widenAllOne
              : m.widenAll.replace("{n}", String(next.total))
            : (next.total - total === 1 ? m.widenOne : m.widenMany)
                .replace("{n}", String(next.total - total))
                .replace("{distance}", `${next.scope} ${unit}`),
        more: (everywhere - total === 1 ? m.scopeMoreOne : m.scopeMoreMany).replace(
          "{n}",
          String(everywhere - total),
        ),
      }
    : null
  // Ticket 15 (COMPONENT-STATES §3 Pagination): a page of the list, its cards and markers; ticket 91 keeps the pages
  // shown before it in this search, and links on.
  const page = {
    from,
    ids: shops.map((shop) => shop.id),
    cards: shops.map((shop, i) => (
      <ShopCard key={shop.id} shop={shop} position={from + i} unit={unit} />
    )),
    markers,
  }
  // ADR-0005 §5: city-level listings a view leaves out are never dropped silently. Each place's note links to the view
  // that counts it again; the status line reads the notes out with the count.
  // Ticket 27 (D-071): the near-me scope, said plainly, with a way to widen it (the view doubled about its centre, while
  // doubling still widens it: the widest view has no link).
  const nearLabel =
    view &&
    near &&
    format(m.nearYou, {
      distance: `${Math.max(1, Math.round(inUnit(boxWidthKm(view), unit)))} ${unit}`,
      rounding: formatDistance(1, unit), // the position is rounded to about 1 km (ticket 27)
    })
  const nearWider = view && scaleBox(view, 2)
  const nearWidens = Boolean(view && nearWider && nearWider.some((v, i) => v !== view[i]))
  const notes = view
    ? [
        ...(nearLabel
          ? [
              {
                key: "near",
                before: nearLabel,
                after: "",
                link: nearWidens ? m.nearWiden : "",
                href: exploreHref({ ...parsed.query, cursor: undefined, bbox: nearWider! }),
                text: nearWidens ? `${nearLabel}${m.nearWiden}` : nearLabel,
              },
            ]
          : []),
        ...leftOut.map((place) => {
          const one = place.shops === 1
          const [before, after] = around(
            (one ? m.cityLevelOutOne : m.cityLevelOutMany)
              .replace("{n}", String(place.shops))
              .replace("{place}", place.place),
            "zoom",
          )
          const link = one ? m.includeIt : m.includeThem
          return {
            key: place.slug,
            before,
            after,
            link,
            href: exploreHref({
              ...parsed.query,
              cursor: undefined,
              bbox: zoomToInclude(view, place.landAreaKm2),
            }),
            text: `${before}${link}${after}`,
          }
        }),
      ]
    : []
  // The empty state clears the filters when there are some, else the text (FR-006).
  const clear = pills.length
    ? { clearHref: exploreHref(unfiltered) }
    : q
      ? {
          clearHref: exploreHref({ ...unfiltered, q: undefined }),
          clearLabel: m.clearSearch,
          body: m.zeroBodyText,
        }
      : {}
  // An empty view widens to a view that counts a left-out place again, or doubles; near the widest view a search takes
  // it cannot, and Show all is the way out.
  const wider =
    view && (leftOut[0] ? zoomToInclude(view, leftOut[0].landAreaKm2) : scaleBox(view, 2))
  const widens = Boolean(view && wider && wider.some((v, i) => v !== view[i]))
  // Ticket 90 (D-025: a compact search bar with the results at the top): once a search is active (a place, text or a
  // filter), the introduction gives way to the search bar on every width. Following the map alone keeps it, so the map
  // never moves under the pointer. Phones already open on the map (D-026).
  const searching = Boolean(place || q || parsed.placeInput || pills.length)
  // Ticket 90: an empty scope keeps its geography, the searched place marked on the static plate.
  const anchorPoint =
    !shops.length && !parsed.query.cursor && widen && anchor ? await placePoint(anchor.slug) : null
  const sortNote = !anchor
    ? view && parsed.query.sort !== "name"
      ? m.sortNote.replace("{anchor}", m.viewCentre)
      : q && parsed.query.sort !== "name"
        ? m.sortNoteText
        : m.sortNoteNoPlace
    : (parsed.query.sort === "name"
        ? m.sortNoteName
        : parsed.query.sort === "distance"
          ? m.sortNoteDistance
          : m.sortNote
      ).replace("{anchor}", m.anchor.replace("{place}", anchor.name_en))

  /** The widened-scope note and the sort: in the results' head, or after the cards in the landscape panel. */
  const widenAndSort = (sortId: string) => (
    <>
      {widen ? (
        <p className="mt-1 t-caption">
          {widen.more}{" "}
          <Link href={widen.href} className={cn("text-link", underlineLink)}>
            {widen.label}
          </Link>
        </p>
      ) : null}
      <div className="mt-3">
        <SortForm
          id={sortId}
          sort={search.sort}
          hasPlace={Boolean(parsed.query.place)}
          keep={[
            ...new URLSearchParams(
              serializeQuery({ ...parsed.query, sort: undefined, cursor: undefined }),
            ),
          ]}
        />
      </div>
    </>
  )

  // Whether the results shell below has a map: the panel layout of landscape phones is drawn from the main itself, so it
  // is there when the browser first paints, before the shell is parsed (globals.css).
  const hasMap = Boolean((shops.length || view || wide) && (markers.length || view || wide))
  return (
    <main
      id="main"
      data-has-map={hasMap ? "" : undefined}
      className="explore-main page-container flex-1 pt-3 pb-12 md:py-16"
    >
      {/* Ticket 44: a search (its place, never sent, scopes the count; text is never sent either) and each facet it
      filters by. */}
      <ActivityBeacon
        scope="explore"
        context={[place, q, parsed.placeInput].filter(Boolean).join(" ")}
        events={[
          ...((place || q || parsed.placeInput) && !wide
            ? [["search_performed", total ? "results" : "none"] as const]
            : []),
          ...FILTER_KEYS.filter((key) => parsed.query[key]?.length).map(
            (key) => ["filter_applied", key] as const,
          ),
          ...(parsed.query.inHouse ? [["filter_applied", "in_house"] as const] : []),
        ]}
      />
      {/* Ticket 28: phones open on the map, so the introduction gives way to one row of search and Filters; ticket 90:
      on every width once a search is active. The heading stays for screen readers. */}
      <p
        className={cn(
          "t-label text-muted-foreground max-md:hidden land:hidden",
          searching && "hidden",
        )}
      >
        {m.eyebrow}
      </p>
      <h1 className={cn("t-h1 mt-4 max-md:sr-only land:sr-only", searching && "sr-only")}>
        {m.title}
      </h1>
      <p
        className={cn("t-lede mt-4 max-w-reading max-md:hidden land:hidden", searching && "hidden")}
      >
        {m.lede}
      </p>
      {/* Ticket 34: in landscape this row heads the results panel (globals.css). */}
      <div
        data-shell-search
        className="max-md:flex max-md:flex-wrap max-md:items-end max-md:gap-x-2 max-md:gap-y-3 land:flex land:items-end land:gap-x-2"
      >
        <SearchForm
          // A new search starts the box again from what the link searches, idle.
          key={exploreHref({ ...parsed.query, cursor: undefined })}
          value={q ?? anchor?.name_en ?? parsed.placeInput ?? ""}
          className={cn(
            "max-md:mt-0 max-md:min-w-0 max-md:flex-1 land:mt-0 land:min-w-0 land:flex-1",
            searching && "mt-0",
          )}
        />
        <div className="mt-6 grid gap-3 max-md:contents land:contents">
          <FilterForm
            // A new search is a new form: removing a pill, Clear all, Back or a wider scope always shows the link's
            // filters and its count.
            key={`${exploreHref({ ...parsed.query, cursor: undefined })} ${total}`}
            facets={facets}
            query={parsed.query}
            keep={[...new URLSearchParams(serializeQuery(unfiltered))]}
            applied={pills.length}
            total={wide ? null : total}
          />
          {pills.length ? (
            <div data-filters-pills className="grid gap-2 max-md:basis-full">
              <ul aria-label={m.filters.applied} className="flex flex-wrap items-center gap-2">
                {pills.map((pill) => (
                  <li key={pill.href} className={appliedPill}>
                    {pill.label}
                    <Link
                      href={pill.href}
                      aria-label={format(m.filters.remove, { value: pill.label })}
                      className="grid size-7 place-items-center rounded-full t-fade hover:bg-accent pointer-coarse:size-11 max-md:size-11"
                    >
                      <XIcon aria-hidden="true" className="size-4" />
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href={exploreHref(unfiltered)} className={cn("text-link", underlineLink)}>
                    {m.filters.clearAll}
                  </Link>
                </li>
              </ul>
            </div>
          ) : null}
        </div>
      </div>

      {parsed.dropped || parsed.placeInput || parsed.typed || (q && parsed.suggestions.length) ? (
        <div
          data-notice-band
          className={cn(band, "mt-2 grid max-w-reading gap-2 text-(length:--fs-small)")}
        >
          {parsed.dropped ? <p>{m.malformed}</p> : null}
          {parsed.placeInput && parsed.suggestions.length ? (
            <PlaceSuggestions
              lead={placeNotice(m.placeAmbiguous, parsed.placeInput)}
              slugs={parsed.suggestions}
              placeOf={placeOf}
            />
          ) : parsed.placeInput ? (
            <p>{placeNotice(m.placeUnknown, parsed.placeInput)}</p>
          ) : q && parsed.suggestions.length ? (
            // Ticket 12: text that could also mean a place searches names, and offers the places.
            <PlaceSuggestions lead={m.textPlaces} slugs={parsed.suggestions} placeOf={placeOf} />
          ) : null}
          {parsed.typed ? (
            // Ticket 19: a place or specialties were read from the text; the same words as a shop name are one link away.
            <p>
              {m.typedRead[parsed.typed.read]}{" "}
              <Link href={exploreHref(parsed.typed.query)} className="font-medium">
                {format(m.searchAsName, { text: parsed.typed.query.q! })}
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}

      <section aria-labelledby="results" className="mt-10 max-md:mt-3">
        <h2 id="results" className="sr-only">
          {m.resultsLabel}
        </h2>
        {shops.length || view || wide ? (
          // Ticket 11: list and map side by side from lg (list about 40%), the map sticky; on md the map sits between the
          // count and the cards. Ticket 28: on phones the map fills the first screen under the results sheet. The map
          // follows the list in focus order.
          <>
            <noscript>
              <style>{NO_SCRIPT_SHELL}</style>
            </noscript>
            <ResultPages
              firstHref={exploreHref({ ...parsed.query, cursor: undefined })}
              page={page}
              total={total}
              next={nextPage ? exploreHref({ ...parsed.query, cursor: nextPage }) : null}
            >
              <ResultsShell
                view={shownAs}
                query={parsed.query}
                head={
                  <>
                    <p role="status" className="t-label">
                      {count}
                      {demo ? ` · ${m.demo}` : null}
                      {notes.length ? (
                        <span className="sr-only">. {notes.map((n) => n.text).join(" ")}</span>
                      ) : null}
                    </p>
                    <ShownRange />
                    {notes.map((note) => (
                      <p key={note.key} className="mt-1 t-caption">
                        {note.before}
                        {note.link ? (
                          <Link href={note.href} className={cn("text-link", underlineLink)}>
                            {note.link}
                          </Link>
                        ) : null}
                        {note.after}
                      </p>
                    ))}
                    {/* Landscape phones (ticket 34): the panel's head is the count; these follow the cards. A view too
                    wide to search lists nothing to sort (geo-expansion ticket 18). */}
                    {wide ? null : (
                      <>
                        <div className="land:hidden">{widenAndSort("sort")}</div>
                        {/* Phones put these after the cards, so the sheet shows the first card (COMPONENT-STATES §3a).
                        The note stays in the header elsewhere (COPY §5: never by payment, beside the results). */}
                        <div className="mt-2 max-md:hidden land:hidden">
                          <p className="max-w-reading t-caption">
                            {sortNote}{" "}
                            <Link
                              href="/methodology#ranking"
                              className={cn("text-link", underlineLink)}
                            >
                              {m.howSorting}
                            </Link>
                          </p>
                          <NotOnMap />
                        </div>
                      </>
                    )}
                  </>
                }
                list={
                  <div className="grid content-start gap-6">
                    {wide ? (
                      <EmptyPanel seed="explore-wide" title={m.wideViewTitle}>
                        <p>{m.wideViewBody}</p>
                        <Button asChild variant="secondary">
                          <Link href={exploreHref(withoutView)}>{m.wideViewLeave}</Link>
                        </Button>
                      </EmptyPanel>
                    ) : view && !shops.length ? (
                      // An empty view keeps the map and the notes above. When nothing matches anywhere either, and the view
                      // leaves no city-level shop out, it is the zero-results state (COPY §5 "Empty view" is for shops that
                      // match outside the view).
                      everyMatch || leftOut.length ? (
                        <EmptyPanel seed="explore-view" title={m.emptyView}>
                          <div className="flex flex-wrap gap-3">
                            {widens ? (
                              <Button asChild variant="secondary">
                                <Link
                                  href={exploreHref({
                                    ...parsed.query,
                                    cursor: undefined,
                                    bbox: wider!,
                                  })}
                                >
                                  {m.zoomOut}
                                </Link>
                              </Button>
                            ) : null}
                            {everyMatch ? (
                              <Button asChild variant="outline">
                                <Link href={exploreHref(withoutView)}>
                                  {m.showAll.replace("{n}", String(everyMatch))}
                                </Link>
                              </Button>
                            ) : null}
                          </div>
                        </EmptyPanel>
                      ) : (
                        <NoResults {...clear} />
                      )
                    ) : null}
                    <ShownCards className="grid content-start gap-4 md:grid-cols-2 lg:grid-cols-1 land:grid-cols-1 land:gap-2" />
                    <MorePages />
                    {wide ? null : (
                      <>
                        <div className="hidden land:block">{widenAndSort("sort-landscape")}</div>
                        <div className="md:hidden land:block">
                          <p className="max-w-reading t-caption">
                            {sortNote}{" "}
                            <Link
                              href="/methodology#ranking"
                              className={cn("text-link", underlineLink)}
                            >
                              {m.howSorting}
                            </Link>
                          </p>
                          <NotOnMap />
                        </div>
                      </>
                    )}
                  </div>
                }
                map={
                  markers.length || view || wide ? (
                    <div
                      role="region"
                      aria-label={m.map.label}
                      data-shell-map
                      className={cn(
                        mapFrame,
                        "h-80 [grid-area:map] sheet:absolute sheet:inset-0 sheet:h-auto sheet:rounded-none sheet:border-0 md:h-96 lg:sticky lg:top-24 lg:h-[calc(100dvh-8rem)] lg:self-start",
                      )}
                    >
                      {/* The static plate: shown at once, kept if the live map never loads. */}
                      <AtlasPlate />
                      {/* A new search (place, scope, filters) is a new map, so its loading and failure states start over;
                    following the map, another page or another order keeps it (ticket 20). */}
                      <ExploreMap
                        key={exploreHref({
                          ...parsed.query,
                          bbox: undefined,
                          wide: undefined,
                          cursor: undefined,
                          sort: undefined,
                          pageSize: undefined,
                          view: undefined,
                        })}
                        query={parsed.query}
                        published={published}
                      />
                    </div>
                  ) : null
                }
              />
            </ResultPages>
          </>
        ) : parsed.query.cursor ? (
          // A page past the end: what followed was suppressed, or the link is old.
          <EmptyPanel seed="explore-end" title={m.pageEnd}>
            <Button asChild variant="secondary">
              <Link href={exploreHref({ ...parsed.query, cursor: undefined })}>{m.firstPage}</Link>
            </Button>
          </EmptyPanel>
        ) : widen ? (
          // Ticket 90: beside the static plate with the searched place marked, so the scope keeps its geography.
          <div className="grid gap-6 md:grid-cols-2 md:items-start">
            <EmptyPanel
              seed="explore-scope"
              title={m.scopeEmpty
                .replace("{distance}", `${step} ${unit}`)
                .replace("{place}", anchor!.name_en)}
            >
              <p>{widen.more}</p>
              <Button asChild variant="secondary">
                <Link href={widen.href}>{widen.label}</Link>
              </Button>
            </EmptyPanel>
            <div
              data-testid="scope-plate"
              className={cn(mapFrame, "h-56 max-md:order-first md:h-80")}
            >
              <AtlasPlate mark={anchorPoint} />
            </div>
          </div>
        ) : (
          <NoResults {...clear} />
        )}
      </section>
    </main>
  )
}
