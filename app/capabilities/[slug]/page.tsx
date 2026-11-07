import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { cache } from "react"

import { ShopCard } from "@/components/discovery/shop-card"
import { Button } from "@/components/ui/button"
import { activeCapability, definitionApproved } from "@/lib/capabilities"
import { isDemoMode } from "@/lib/demo-mode"
import { exploreHref } from "@/lib/discovery/query"
import { searchShops } from "@/lib/discovery/search"
import { format, messages } from "@/lib/messages"
import { listIndexable, NOT_FOR_INDEX } from "@/lib/seo"
import { jsonLdScript } from "@/lib/shops/json-ld"
import { siteUrl } from "@/lib/site-url"

// Ticket 41 (FR-039, FR-037, FR-042; spec §3): a page per active process or finishing. Its definition in plain words,
// and the published shops that list it, in the FR-011 order of a search without a place (by name: no editorial boost).
// The Proxy answers 404 for an inactive or unknown term before the page streams. The page is for search engines only
// with an approved definition and at least 3 shops (lib/seo.ts); otherwise noindex and out of the sitemap.
const m = messages.capabilities

// Lists are read at request time (ADR-0007 amendment); the page renders completely on the server, like Explore.
export const instant = false

const load = cache(async (slug: string) => {
  const term = await activeCapability(slug)
  if (!term) notFound()
  const [results, approved] = await Promise.all([
    searchShops({
      radiusKm: null,
      sort: "relevance",
      pageSize: 50,
      terms: { [term.kind]: [term.id] },
    }),
    definitionApproved(term.id, term.kind),
  ])
  return { term, results, approved, indexable: listIndexable(approved, results.total) }
})

export async function generateMetadata({
  params,
}: PageProps<"/capabilities/[slug]">): Promise<Metadata> {
  const { term, indexable } = await load((await params).slug)
  const path = `/capabilities/${term.id}`
  const title = format(m.title, { capability: term.label })
  return {
    title,
    description: term.definition,
    alternates: { canonical: path },
    openGraph: {
      title: format(m.ogTitle, { capability: term.label, brand: messages.brand.name }),
      url: path,
    },
    ...(!indexable && { robots: NOT_FOR_INDEX }),
  }
}

export default async function CapabilityPage({ params }: PageProps<"/capabilities/[slug]">) {
  const { term, results, approved } = await load((await params).slug)
  const site = siteUrl()
  const path = `/capabilities/${term.id}`
  // An unapproved definition shows only in demo mode, labelled as a draft (D-035).
  const definition = approved || isDemoMode(process.env.DEMO_MODE) ? term.definition : null
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: format(m.title, { capability: term.label }),
    url: new URL(path, site).href,
    ...(definition && {
      about: { "@type": "DefinedTerm", name: term.label, description: definition },
    }),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: results.shops.length,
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
        <p className="t-label text-muted-foreground">
          {term.kind === "process" ? m.process : m.finishing}
        </p>
        <h1 className="t-h1 mt-4 break-words">{format(m.title, { capability: term.label })}</h1>
        {definition ? (
          <div className="mt-4 grid gap-2">
            {approved ? null : <p className="t-label text-muted-foreground">{m.draftDefinition}</p>}
            <p className="t-lede">{definition}</p>
          </div>
        ) : null}
      </header>
      <section aria-labelledby="capability-shops" className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="capability-shops" className="t-label">
            {format(results.total === 1 ? m.countOne : m.countMany, { n: results.total })}
          </h2>
          <Button asChild variant="secondary">
            <Link href={exploreHref({ [term.kind]: [term.id] })}>{m.onTheMap}</Link>
          </Button>
        </div>
        {results.shops.length < results.total ? (
          <p className="mt-2 t-caption">
            {format(m.firstOf, { shown: results.shops.length, n: results.total })}
          </p>
        ) : null}
        {results.total ? (
          <ol className="mt-6 grid gap-4 md:grid-cols-2">
            {results.shops.map((shop, i) => (
              <ShopCard key={shop.id} shop={shop} position={i + 1} />
            ))}
          </ol>
        ) : (
          <p className="mt-6 max-w-reading">{m.none}</p>
        )}
      </section>
    </main>
  )
}
