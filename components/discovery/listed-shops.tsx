import Link from "next/link"

import { EmptyPanel } from "@/components/discovery/empty-panel"
import { ShopCard } from "@/components/discovery/shop-card"
import { Button } from "@/components/ui/button"
import type { Unit } from "@/lib/discovery/query"
import type { SearchResult } from "@/lib/discovery/search"
import { format, messages } from "@/lib/messages"

/*
 * The shop list of a place or capability page (tickets 40 and 41): the count as its heading, the link into Explore,
 * the order it follows, a note when one page cuts it, the directory cards, and the empty panel when no shop lists it.
 */
const m = messages.lists

export function ListedShops({
  id,
  heading,
  explore,
  note,
  empty,
  results,
  unit,
}: {
  id: string
  heading: string
  /** The same search in Explore, which pages through all of it. */
  explore: string
  note?: string
  /** The empty panel's title; a page that is a 404 without shops (a place) has none. */
  empty?: string
  results: SearchResult
  /** The unit its cards' distances read in (a place page's country, ticket 12). */
  unit?: Unit
}) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id={id} className="t-label">
          {heading}
        </h2>
        {results.total ? (
          <Button asChild variant="secondary">
            <Link href={explore}>{m.onTheMap}</Link>
          </Button>
        ) : null}
      </div>
      {note && results.total ? <p className="mt-2 t-caption">{note}</p> : null}
      {results.shops.length < results.total ? (
        <p className="mt-2 t-caption">
          {format(m.firstOf, { shown: results.shops.length, n: results.total })}
        </p>
      ) : null}
      {results.total ? (
        <ol className="mt-6 grid gap-4 md:grid-cols-2">
          {results.shops.map((shop, i) => (
            <ShopCard key={shop.id} shop={shop} position={i + 1} websiteFrom="list" unit={unit} />
          ))}
        </ol>
      ) : empty ? (
        <div className="mt-6">
          <EmptyPanel seed={id} title={empty}>
            <Button asChild variant="outline">
              <Link href="/add-shop">{messages.nav.addShop}</Link>
            </Button>
          </EmptyPanel>
        </div>
      ) : null}
    </section>
  )
}
