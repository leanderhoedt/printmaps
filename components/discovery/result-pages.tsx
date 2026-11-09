"use client"

import Link from "next/link"
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { RESULTS_LIST, scrollListTo } from "@/lib/map/shell"
import type { MapShop } from "@/lib/map/shops"
import { format } from "@/lib/message-format"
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

/** One page of results as the server renders it: where it starts, its shops' ids, their cards and markers. */
export type ResultPage = { from: number; ids: string[]; cards: ReactNode[]; markers: MapShop[] }

type Shown = {
  from: number
  to: number
  cards: ReactNode[]
  markers: MapShop[]
  total: number
  /** The next page's link, if there is one. */
  next: string | null
  firstHref: string
  /** Whether the list shows less than every result (a range and page links then show). */
  paged: boolean
  expect: (from: number) => void
}
const ShownContext = createContext<Shown | null>(null)
const useShown = () => useContext(ShownContext)!

/** The markers of every shown card, for the map (ticket 91). */
export const useShownMarkers = () => useShown().markers

export function ResultPages({
  firstHref,
  page,
  total,
  next,
  children,
}: {
  /** The search's first page: also what identifies the search, so another one starts over. */
  firstHref: string
  page: ResultPage
  total: number
  next: string | null
  children: ReactNode
}) {
  // The pages seen in this search, by their first position; the page in the link always comes from the server. Kept as
  // each new page arrives (a new search starts over).
  const [kept, setKept] = useState(() => ({
    search: firstHref,
    page,
    pages: new Map([[page.from, page]]),
  }))
  let pages = kept.pages
  const arriving = kept.page !== page
  if (arriving) {
    pages = new Map(kept.search === firstHref ? kept.pages : [])
    pages.set(page.from, page)
    setKept({ search: firstHref, page, pages })
  }
  // The run of kept pages that ends with this one, each starting where the one before ended. A list that changed
  // between pages could repeat a shop: it shows once, card and marker.
  const { from, cards, markers } = useMemo(() => {
    const run = [page]
    while (run[0]!.from > 1) {
      const before = [...pages.values()].find((p) => p.from + p.ids.length === run[0]!.from)
      if (!before) break
      run.unshift(before)
    }
    const listed = new Set<string>()
    const cards: ReactNode[] = []
    const markers: MapShop[] = []
    for (const p of run) {
      p.ids.forEach((id, i) => {
        if (listed.has(id)) return
        listed.add(id)
        cards.push(p.cards[i])
      })
      for (const shop of p.markers)
        if (listed.has(shop.id) && !markers.some((s) => s.id === shop.id)) markers.push(shop)
    }
    return { from: run[0]!.from, cards, markers }
  }, [pages, page])
  const to = page.from + page.ids.length - 1
  // After Show more: the new page's first card takes focus, and how many came is said (COMPONENT-STATES §3). Another
  // page arriving (Back, Forward, a new search) clears both.
  const [awaiting, setAwaiting] = useState<number | null>(null)
  const [arrived, setArrived] = useState<{ from: number; id: string; said: string } | null>(null)
  if (arriving) {
    if (awaiting !== null) setAwaiting(null)
    setArrived(
      awaiting === page.from
        ? {
            from: page.from,
            id: page.ids[0]!,
            said: format(page.ids.length === 1 ? m.moreShownOne : m.moreShown, {
              n: page.ids.length,
              from: page.from,
              to,
            }),
          }
        : null,
    )
  }
  useEffect(() => {
    const card = arrived && document.querySelector(`[data-shop-card="${CSS.escape(arrived.id)}"]`)
    if (!card) return
    // Focus without moving the page: on phones the list scrolls inside the results sheet, and the page must stay put
    // under the map (COMPONENT-STATES §3a); elsewhere the new card comes into view.
    card.querySelector<HTMLElement>("a[href]")?.focus({ preventScroll: true })
    const list = document.getElementById(RESULTS_LIST)
    if (list && list.scrollHeight > list.clientHeight) scrollListTo(list, card)
    else card.scrollIntoView({ block: "nearest" })
  }, [arrived])
  const value: Shown = {
    from,
    to,
    cards,
    markers,
    total,
    next,
    firstHref,
    paged: from > 1 || next !== null,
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

/** "Showing 1–100 of 140." once the list does not show every result. */
export function ShownRange() {
  const { from, to, total, paged } = useShown()
  if (!paged) return null
  return <p className="mt-1 t-caption">{format(m.shownRange, { from, to, total })}</p>
}

/** "2 results have no marker…": shown cards whose location is not public (counted over every shown page). */
export function NotOnMap() {
  const { cards, markers } = useShown()
  const n = cards.length - markers.length
  if (n <= 0) return null
  return (
    <p className="mt-1 t-caption">{format(n === 1 ? m.map.notOnMap : m.map.notOnMapMany, { n })}</p>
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
  const { from, to, next, firstHref, paged, expect } = useShown()
  if (!paged) return null
  return (
    <nav aria-label={m.pagesLabel} className="flex flex-wrap items-center gap-x-6 gap-y-3">
      {next ? (
        <Button asChild variant="secondary">
          <Link href={next} scroll={false} onClick={() => expect(to + 1)}>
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
