import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"
import { cache } from "react"

import { ListedShops } from "@/components/discovery/listed-shops"
import { mileCountries } from "@/lib/countries"
import { publicDb } from "@/lib/db/pool"
import { isDemoMode } from "@/lib/demo-mode"
import { anchorUnit, exploreHref } from "@/lib/discovery/query"
import { format, messages } from "@/lib/messages"
import { placeIndexable, placeIntro } from "@/lib/place-intros"
import { placeShops } from "@/lib/discovery/search"
import { findPlacePage } from "@/lib/place-pages"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { jsonLdScript, shopListJsonLd } from "@/lib/shops/json-ld"
import { siteUrl } from "@/lib/site-url"
import { placePath } from "@/lib/places"

// Ticket 40 (FR-039, FR-042, FR-054; docs/04 on-site SEO): a city page. The place's own published shops, read from the
// discovery search (its place only, ranked as Explore ranks it), under its approved intro. The canonical path is the
// English exonym; any other name of the place redirects to it (308). A place with no published shop is a 404. The page
// is for search engines only with an approved intro and at least 3 shops (lib/place-intros.ts); otherwise noindex, and
// absent from the sitemap. Before the release gate the whole site is noindex anyway (lib/seo.ts).
const m = messages.places

// The list is read at request time (lists are never cached, ADR-0007 amendment) and the page renders completely on the
// server, like Explore: a blocking route, not a streamed one.
export const instant = false

/**
 * One read per request, shared by the metadata and the page (React `cache`, which compares its arguments by identity:
 * the two strings, not the params object each of them gets).
 */
const load = cache(async (country: string, city: string) => {
  const place = await findPlacePage(country, city)
  if (!place) notFound()
  if (!place.canonical) permanentRedirect(placePath(place.country, place.slug))
  const [results, intro, miles] = await Promise.all([
    placeShops(place.slug),
    placeIntro(place.country, place.slug),
    mileCountries(publicDb()),
  ])
  if (!results.total) notFound()
  const unit = anchorUnit(miles, place.country.toUpperCase()) // ticket 12: its cards' distances
  return { place, results, intro, unit, indexable: placeIndexable(intro, results.total) }
})

export async function generateMetadata({
  params,
}: PageProps<"/places/[country]/[city]">): Promise<Metadata> {
  const { country, city } = await params
  const { place, results, indexable } = await load(country, city)
  const path = placePath(place.country, place.slug)
  const title = format(m.title, { place: place.name })
  return {
    title,
    description: format(results.total === 1 ? m.countOne : m.countMany, {
      n: results.total,
      place: place.name,
    }),
    alternates: { canonical: path },
    openGraph: {
      // N-7 (owner 2026-11-19): demo data says so in the link's own title, as in its preview.
      title: format(
        results.demo || isDemoMode(process.env.DEMO_MODE) ? m.ogDemoLinkTitle : m.ogTitle,
        {
          place: place.name,
          brand: messages.brand.name,
        },
      ),
      url: path,
      type: "website",
    },
    ...(!indexable && { robots: NOT_FOR_INDEX }),
  }
}

export default async function PlacePage({ params }: PageProps<"/places/[country]/[city]">) {
  const { country, city } = await params
  const { place, results, intro, unit } = await load(country, city)
  const site = siteUrl()
  const path = placePath(place.country, place.slug)
  // The intro shows when approved, or as a labelled draft in demo mode (D-035).
  const shownIntro = intro && (intro.approved || isDemoMode(process.env.DEMO_MODE)) ? intro : null
  const jsonLd = shopListJsonLd(format(m.title, { place: place.name }), path, results.shops, site)
  return (
    <main id="main" className="page-container flex-1 py-12 md:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <header className="max-w-reading">
        <p className="t-label text-muted-foreground">{m.eyebrow}</p>
        <h1 className="t-h1 mt-4 break-words">{format(m.title, { place: place.name })}</h1>
        {/* Where the place is: it tells same-named places apart (geo-expansion ticket 03). */}
        <p className="t-label mt-2 text-muted-foreground">{place.where}</p>
        {shownIntro ? (
          <div className="mt-4 grid gap-2">
            {shownIntro.approved ? null : (
              <p className="t-label text-muted-foreground">{m.draftIntro}</p>
            )}
            <p className="t-lede">{shownIntro.text}</p>
          </div>
        ) : null}
      </header>
      <ListedShops
        id="place-shops"
        heading={format(results.total === 1 ? m.countOne : m.countMany, {
          n: results.total,
          place: place.name,
        })}
        explore={exploreHref({ place: place.slug })}
        results={results}
        unit={unit}
      />
    </main>
  )
}
