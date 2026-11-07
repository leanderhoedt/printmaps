import type { Metadata } from "next"
import Link from "next/link"
import { notFound, permanentRedirect } from "next/navigation"
import { cache } from "react"

import { ShopCard } from "@/components/discovery/shop-card"
import { Button } from "@/components/ui/button"
import { isDemoMode } from "@/lib/demo-mode"
import { exploreHref } from "@/lib/discovery/query"
import { searchShops } from "@/lib/discovery/search"
import { format, messages } from "@/lib/messages"
import { placeIndexable, placeIntro } from "@/lib/place-intros"
import { findPlacePage } from "@/lib/place-pages"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { jsonLdScript } from "@/lib/shops/json-ld"
import { siteUrl } from "@/lib/site-url"

// Ticket 40 (FR-039, FR-042, FR-054; docs/04 on-site SEO): a city page. The place's own published shops, read from the
// discovery search (its place only, ranked as Explore ranks it), under its approved intro. The canonical path is the
// English exonym; any other name of the place redirects to it (308). A place with no published shop is a 404. The page
// is for search engines only with an approved intro and at least 3 shops (lib/place-intros.ts); otherwise noindex, and
// absent from the sitemap. Before the release gate the whole site is noindex anyway (lib/seo.ts).
const m = messages.places

// The list is read at request time (lists are never cached, ADR-0007 amendment) and the page renders completely on the
// server, like Explore: a blocking route, not a streamed one.
export const instant = false

/** One read per request, shared by the metadata and the page (React `cache`). */
const load = cache(async ({ country, city }: { country: string; city: string }) => {
  const place = await findPlacePage(country, city)
  if (!place) notFound()
  if (!place.canonical) permanentRedirect(`/places/${place.country}/${place.slug}`)
  const [results, intro] = await Promise.all([
    searchShops({ place: place.slug, radiusKm: 0, sort: "relevance", pageSize: 50 }),
    placeIntro(place.country, place.slug),
  ])
  if (!results.total) notFound()
  return { place, results, intro, indexable: placeIndexable(intro, results.total) }
})

export async function generateMetadata({
  params,
}: PageProps<"/places/[country]/[city]">): Promise<Metadata> {
  const { place, results, indexable } = await load(await params)
  const path = `/places/${place.country}/${place.slug}`
  const title = format(m.title, { place: place.name })
  return {
    title,
    description: format(results.total === 1 ? m.countOne : m.countMany, {
      n: results.total,
      place: place.name,
    }),
    alternates: { canonical: path },
    openGraph: {
      title: format(m.ogTitle, { place: place.name, brand: messages.brand.name }),
      url: path,
      type: "website",
    },
    ...(!indexable && { robots: NOT_FOR_INDEX }),
  }
}

export default async function PlacePage({ params }: PageProps<"/places/[country]/[city]">) {
  const { place, results, intro } = await load(await params)
  const site = siteUrl()
  const path = `/places/${place.country}/${place.slug}`
  // The intro shows when approved, or as a labelled draft in demo mode (D-035).
  const shownIntro = intro && (intro.approved || isDemoMode(process.env.DEMO_MODE)) ? intro : null
  // Honest structured data: the page and the list of its shops' profiles, nothing claimed beyond the cards.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: format(m.title, { place: place.name }),
    url: new URL(path, site).href,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: results.shops.length, // the shops this page lists
      itemListElement: results.shops.map((shop, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: new URL(`/shops/${shop.slug}`, site).href,
        name: shop.name,
      })),
    },
  }
  return (
    <main id="main" className="page-container flex-1 py-12 md:py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />
      <header className="max-w-reading">
        <p className="t-label text-muted-foreground">{m.eyebrow}</p>
        <h1 className="t-h1 mt-4 break-words">{format(m.title, { place: place.name })}</h1>
        {shownIntro ? (
          <div className="mt-4 grid gap-2">
            {shownIntro.approved ? null : (
              <p className="t-label text-muted-foreground">{m.draftIntro}</p>
            )}
            <p className="t-lede">{shownIntro.text}</p>
          </div>
        ) : null}
      </header>
      <section aria-labelledby="place-shops" className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="place-shops" className="t-label">
            {format(results.total === 1 ? m.countOne : m.countMany, {
              n: results.total,
              place: place.name,
            })}
          </h2>
          <Button asChild variant="secondary">
            <Link href={exploreHref({ place: place.slug })}>{m.onTheMap}</Link>
          </Button>
        </div>
        {results.shops.length < results.total ? (
          <p className="mt-2 t-caption">
            {format(m.firstOf, { shown: results.shops.length, n: results.total })}
          </p>
        ) : null}
        <ol className="mt-6 grid gap-4 md:grid-cols-2">
          {results.shops.map((shop, i) => (
            <ShopCard key={shop.id} shop={shop} position={i + 1} />
          ))}
        </ol>
      </section>
    </main>
  )
}
