"use client"

import Link from "next/link"
import {
  createContext,
  isValidElement,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"

import { Button } from "@/components/ui/button"
import { RESULTS_LIST } from "@/lib/map/shell"
import type { MapShop } from "@/lib/map/shops"
import { underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"
import exploreMessages from "@/messages/en/explore.json"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const m = exploreMessages

/*
 * Ticket 91 (D-051, COMPONENT-STATES §3 Pagination): Show more on Explore. Every page is a real cursor link that the
 * server renders on its own (numbered on, "Showing 51–100 of 140", Back to the start), so it works without JavaScript
 * and crawlers follow it. With JavaScript the link is a client navigation that keeps the scroll, and the pages seen in
 * this search stay: the list and the map show every page from the first one kept up to the page in the link, focus moves
 * to the first new card and the count of new shops is announced. The link and the history follow each page, so Back and
 * Forward show the list as it was; a reload shows the page in the link, as a shared link does. A new search starts over.
 */

/** One page of results as the server renders it: where it starts, its cards and its markers. */
export type ResultPage = { from: number; cards: ReactNode[]; markers: MapShop[] }

type Shown = {
  from: number
  to: number
  cards: ReactNode[]
  markers: MapShop[]
  total: number
  next: { href: string; from: number } | null
  firstHref: string
  expect: (from: number) => void
}
const ShownContext = createContext<Shown | null>(null)

/** The markers of every shown card, for the map (ticket 91); null outside Explore's pages. */
export const useShownMarkers = () => useContext(ShownContext)?.markers ?? null

const keyOf = (node: ReactNode) => (isValidElement(node) ? node.key : null)

export function ResultPages({
  search,
  page,
  total,
  next,
  firstHref,
  children,
}: {
  /** The search without its page: another search starts over. */
  search: string
  page: ResultPage
  total: number
  /** The next page's link and first position, if there is one. */
  next: { href: string; from: number } | null
  firstHref: string
  children: ReactNode
}) {
  // The pages seen in this search, by their first position; the page in the link always comes from the server. Kept as
  // each new page arrives (a new search starts over).
  const [kept, setKept] = useState(() => ({ search, page, pages: new Map([[page.from, page]]) }))
  let pages = kept.pages
  if (kept.page !== page) {
    pages = new Map(kept.search === search ? kept.pages : [])
    pages.set(page.from, page)
    setKept({ search, page, pages })
  }
  // The run of kept pages that ends with this one, each starting where the one before ended.
  const run = [page]
  while (run[0]!.from > 1) {
    const before = [...pages.values()].find((p) => p.from + p.cards.length === run[0]!.from)
    if (!before) break
    run.unshift(before)
  }
  // A list that changed between pages could repeat a shop: it shows once.
  const seen = new Set<unknown>()
  const cards = run
    .flatMap((p) => p.cards)
    .filter((card) => {
      const key = keyOf(card)
      if (key === null) return true
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  const ids = new Set<string>()
  const markers = run.flatMap((p) => p.markers).filter((s) => !ids.has(s.id) && ids.add(s.id))
  const to = page.from + page.cards.length - 1
  // After Show more: the new page's first card takes focus, and how many came is said (COMPONENT-STATES §3).
  const [awaiting, setAwaiting] = useState<number | null>(null)
  const [arrived, setArrived] = useState<{ id: string; said: string } | null>(null)
  if (awaiting !== null && awaiting === page.from) {
    setAwaiting(null)
    setArrived({
      id: String(keyOf(page.cards[0])),
      said: (page.cards.length === 1 ? m.moreShownOne : m.moreShown)
        .replace("{n}", String(page.cards.length))
        .replace("{from}", String(page.from))
        .replace("{to}", String(to)),
    })
  }
  useEffect(() => {
    const card = arrived && document.querySelector(`[data-shop-card="${CSS.escape(arrived.id)}"]`)
    if (!card) return
    // Focus without moving the page: on phones the list scrolls inside the results sheet, and the page must stay put
    // under the map (COMPONENT-STATES §3a); elsewhere the new card comes into view.
    card.querySelector<HTMLElement>("a[href]")?.focus({ preventScroll: true })
    const box = document.getElementById(RESULTS_LIST)
    if (box && box.scrollHeight > box.clientHeight)
      box.scrollTo({
        top: box.scrollTop + card.getBoundingClientRect().top - box.getBoundingClientRect().top - 8,
      })
    else card.scrollIntoView({ block: "nearest" })
  }, [arrived])
  const value: Shown = {
    from: run[0]!.from,
    to,
    cards,
    markers,
    total,
    next,
    firstHref,
    expect: setAwaiting,
  }
  return (
    <ShownContext.Provider value={value}>
      <p role="status" className="sr-only">
        {arrived?.said}
      </p>
      {children}
    </ShownContext.Provider>
  )
}

const useShown = () => useContext(ShownContext)!

/** "Showing 1–100 of 140." once the list does not show every result. */
export function ShownRange() {
  const { from, to, total, next } = useShown()
  if (from === 1 && !next) return null
  return (
    <p className="mt-1 t-caption">
      {m.shownRange
        .replace("{from}", String(from))
        .replace("{to}", String(to))
        .replace("{total}", String(total))}
    </p>
  )
}

/** The cards of every shown page, numbered from the first. */
export function ShownCards({ className }: { className?: string }) {
  const { from, cards } = useShown()
  return (
    <ol data-results start={from} className={className}>
      {cards}
    </ol>
  )
}

/** Show more, a link to the next page; and Back to the start when the first page is not shown. */
export function MorePages() {
  const { from, next, firstHref, expect } = useShown()
  if (!next && from === 1) return null
  return (
    <nav aria-label={m.pagesLabel} className="flex flex-wrap items-center gap-x-6 gap-y-3">
      {next ? (
        <Button asChild variant="secondary">
          <Link href={next.href} scroll={false} onClick={() => expect(next.from)}>
            {m.showMore}
          </Link>
        </Button>
      ) : null}
      {from > 1 ? (
        <Link href={firstHref} className={cn("text-link", underlineLink)}>
          {m.firstPage}
        </Link>
      ) : null}
    </nav>
  )
}
