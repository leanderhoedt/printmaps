import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"

import { ListedShops } from "@/components/discovery/listed-shops"
import {
  activeCapability,
  capabilityCounts,
  capabilityIndexable,
  definitionApproved,
} from "@/lib/capabilities"
import { isDemoMode } from "@/lib/demo-mode"
import { exploreHref } from "@/lib/discovery/query"
import { capabilityShops } from "@/lib/discovery/search"
import { format, messages } from "@/lib/messages"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { jsonLdScript, shopListJsonLd } from "@/lib/shops/json-ld"
import { siteUrl } from "@/lib/site-url"

// Ticket 41 (FR-039, FR-037, FR-042; spec §3): a page per active process or finishing. Its definition in plain words,
// and the published shops that list it, in the FR-011 order of a search without a place (by name: no editorial boost).
// Each card leads with this capability, its provision and evidence (lib/discovery/search.ts). The Proxy answers 404
// for an inactive or unknown term before the page streams. The page is for search engines only with an approved
// definition and at least 3 shops that list it with a known provision (lib/capabilities.ts); otherwise noindex, and
// out of the sitemap.
const m = messages.capabilities

// Lists are read at request time (ADR-0007 amendment); the page renders completely on the server, like Explore.
export const instant = false

const load = cache(async (slug: string) => {
  const term = await activeCapability(slug)
  if (!term) notFound()
  const [results, approved, counts] = await Promise.all([
    capabilityShops(term),
    definitionApproved(term.id, term.kind),
    capabilityCounts(),
  ])
  // An unapproved definition shows only in demo mode, labelled as a draft (D-035), and never in the metadata or the
  // structured data.
  const definition = approved || isDemoMode(process.env.DEMO_MODE) ? term.definition : null
  return {
    term,
    results,
    approved,
    definition,
    indexable: capabilityIndexable(approved, term.id, counts),
  }
})

export async function generateMetadata({
  params,
}: PageProps<"/capabilities/[slug]">): Promise<Metadata> {
  const { term, results, approved, indexable } = await load((await params).slug)
  const path = `/capabilities/${term.id}`
  const title = format(m.title, { capability: term.label })
  return {
    title,
    ...(approved && { description: term.definition }),
    alternates: { canonical: path },
    openGraph: {
      // N-7 (owner 2026-11-19): demo data says so in the link's own title, as in its preview.
      title: format(
        results.demo || isDemoMode(process.env.DEMO_MODE) ? m.ogDemoLinkTitle : m.ogTitle,
        { capability: term.label, brand: messages.brand.name },
      ),
      url: path,
    },
    ...(!indexable && { robots: NOT_FOR_INDEX }),
  }
}

export default async function CapabilityPage({ params }: PageProps<"/capabilities/[slug]">) {
  const { term, results, approved, definition } = await load((await params).slug)
  const path = `/capabilities/${term.id}`
  const jsonLd = {
    ...shopListJsonLd(format(m.title, { capability: term.label }), path, results.shops, siteUrl()),
    ...(approved && {
      about: { "@type": "DefinedTerm", name: term.label, description: term.definition },
    }),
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
      <ListedShops
        id="capability-shops"
        heading={format(results.total === 1 ? m.countOne : m.countMany, { n: results.total })}
        explore={exploreHref({ [term.kind]: [term.id] })}
        note={messages.explore.sortNoteName}
        empty={m.none}
        results={results}
      />
    </main>
  )
}
