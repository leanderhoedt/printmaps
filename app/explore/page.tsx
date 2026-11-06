import type { Metadata } from "next"
import Link from "next/link"

import { EmptyPanel } from "@/components/discovery/empty-panel"
import { NoResults } from "@/components/discovery/no-results"
import { SearchForm } from "@/components/discovery/search-form"
import { ShopCard } from "@/components/discovery/shop-card"
import { Button } from "@/components/ui/button"
import { exploreHref, parseQuery, SCOPES } from "@/lib/discovery/query"
import { getGazetteer, searchShops } from "@/lib/discovery/search"
import { around, messages } from "@/lib/messages"
import { band, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 08 (FR-006, FR-008, FR-010, FR-011, FR-032; TEST-SEAMS S1, J4): the Explore list. The URL is the whole state,
// and the page renders completely on the server, so it works without JavaScript: a blocking route, not a streamed one
// (a streamed result would stay hidden without JavaScript).
export const instant = false

const m = messages.explore

// Equal searches share one canonical link (?place=ghent), whatever was typed: a place name in any language or a postal
// code. A redirect cannot do it here: the shell has streamed, so without JavaScript it would never arrive.
export async function generateMetadata({ searchParams }: PageProps<"/explore">): Promise<Metadata> {
  const parsed = parseQuery(await searchParams, await getGazetteer())
  return {
    title: m.eyebrow,
    description: m.lede,
    alternates: { canonical: exploreHref(parsed.query) },
  }
}

const placeNotice = (template: string, place: string) => around(template, "place").join(place)

export default async function ExplorePage({ searchParams }: PageProps<"/explore">) {
  const places = await getGazetteer()
  const parsed = parseQuery(await searchParams, places)
  const anchor = places.find((p) => p.slug === parsed.query.place)
  const { shops, total, scope, steps, demo } = await searchShops(parsed.query)
  // Ticket 89 (D-045): a place search covers the place and nearby; the visitor widens it to the next step that adds
  // shops (a step that reaches no one more is skipped).
  const km = anchor && scope !== null && scope !== "all" ? scope : null
  const count =
    km !== null
      ? (total === 1 ? m.scopeCountOne : m.scopeCountMany)
          .replace("{n}", String(total))
          .replace("{km}", String(km))
          .replace("{place}", anchor!.name_en)
      : (total === 1 ? m.countOne : m.countMany).replace("{n}", String(total))
  const everywhere = steps?.find((s) => s.scope === "all")?.total ?? total
  const next =
    km === null
      ? undefined
      : steps?.find((s) => SCOPES.indexOf(s.scope) > SCOPES.indexOf(km) && s.total > total)
  const widen = next
    ? {
        href: exploreHref({ ...parsed.query, within: next.scope }),
        label:
          next.scope === "all"
            ? m.widenAll.replace("{n}", String(next.total))
            : (next.total - total === 1 ? m.widenOne : m.widenMany)
                .replace("{n}", String(next.total - total))
                .replace("{km}", String(next.scope)),
        more: (everywhere - total === 1 ? m.scopeMoreOne : m.scopeMoreMany).replace(
          "{n}",
          String(everywhere - total),
        ),
      }
    : null
  const shown =
    total > shops.length
      ? (anchor ? m.shownNearest : m.shownFirst).replace("{shown}", String(shops.length))
      : null

  return (
    <main id="main" className="page-container flex-1 py-12 md:py-16">
      <p className="t-label text-muted-foreground">{m.eyebrow}</p>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="t-lede mt-4 max-w-reading">{m.lede}</p>
      <SearchForm place={anchor?.name_en ?? parsed.placeInput ?? ""} />

      {parsed.dropped || parsed.placeInput ? (
        <div className={cn(band, "mt-2 grid max-w-reading gap-2 text-(length:--fs-small)")}>
          {parsed.dropped ? <p>{m.malformed}</p> : null}
          {parsed.placeInput && parsed.suggestions.length ? (
            <p>
              {placeNotice(m.placeAmbiguous, parsed.placeInput)}{" "}
              {parsed.suggestions.slice(0, 5).map((slug, i) => (
                <span key={slug}>
                  {i ? ", " : ""}
                  <Link href={exploreHref({ place: slug })} className="font-medium">
                    {places.find((p) => p.slug === slug)?.name_en ?? slug}
                  </Link>
                </span>
              ))}
              ?
            </p>
          ) : parsed.placeInput ? (
            <p>{placeNotice(m.placeUnknown, parsed.placeInput)}</p>
          ) : null}
        </div>
      ) : null}

      <section aria-labelledby="results" className="mt-10">
        <h2 id="results" className="sr-only">
          {m.resultsLabel}
        </h2>
        {shops.length ? (
          <>
            <p role="status" className="t-label">
              {count}
              {demo ? ` · ${m.demo}` : null}
            </p>
            {shown ? <p className="mt-1 t-caption">{shown}</p> : null}
            {widen ? (
              <p className="mt-1 t-caption">
                {widen.more}{" "}
                <Link href={widen.href} className={cn("text-link", underlineLink)}>
                  {widen.label}
                </Link>
              </p>
            ) : null}
            <p className="mt-2 max-w-reading t-caption">
              {anchor
                ? m.sortNote.replace("{anchor}", m.anchor.replace("{place}", anchor.name_en))
                : m.sortNoteNoPlace}{" "}
              <Link href="/methodology#ranking" className="text-link underline underline-offset-3">
                {m.howSorting}
              </Link>
            </p>
            <ol className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {shops.map((shop, i) => (
                <ShopCard key={shop.id} shop={shop} position={i + 1} />
              ))}
            </ol>
          </>
        ) : widen && km !== null ? (
          <EmptyPanel
            seed="explore-scope"
            title={m.scopeEmpty.replace("{km}", String(km)).replace("{place}", anchor!.name_en)}
          >
            <p className="relative">{widen.more}</p>
            <Button asChild variant="secondary" className="relative">
              <Link href={widen.href}>{widen.label}</Link>
            </Button>
          </EmptyPanel>
        ) : (
          <NoResults canClear={Object.keys(parsed.query).length > 0} />
        )}
      </section>
    </main>
  )
}
