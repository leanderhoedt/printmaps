"use client"

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type ReactNode,
} from "react"

import { SegmentedControl } from "@/components/brand/segmented-control"
import { exploreHref, type DiscoveryQuery, type View } from "@/lib/discovery/query"
import { messages } from "@/lib/messages"
import { cn } from "@/lib/utils"

/*
 * The Explore results (ticket 28, D-026, COMPONENT-STATES §3a). From md the page's grid lays out the head, the list and
 * the map; the sheet wrapper is `display: contents` there. On phones, with a map: a shell that fills the rest of the
 * first screen, the live map behind a results sheet with three snaps (peek: the count and the first card's edge; half,
 * the default; near-full, over a strip of map). The handle and the sheet's head drag it, a flick going on to the next
 * snap; the handle "Resize results" also cycles on tap, Enter or Space and moves with the arrow keys. The Map | List
 * switch floats on the map: List raises the sheet to near-full, Map brings it back to half. The view goes in the link
 * (`view=list`) and in session memory, which a link naming its view overrides; the map is never made again. The list
 * scrolls without moving the map or the page. A marker tapped on the map raises the sheet to half and shows its card.
 */
const m = messages.explore
const PHONE = "(max-width: 767px)"
const ORDER = ["peek", "half", "full"] as const
type Snap = (typeof ORDER)[number]
const STORE = "atlas-view"
const LIST = "results-list"

/**
 * The sheet's heights in px, for a shell `stage` px tall on a screen `screen` px tall, when the first card's title ends
 * `title` px below the sheet's top (COMPONENT-STATES §3a). Half shows that title where it can, at most 236px, but never
 * shrinks the map band below 45% of a screen 812px or taller, 40% of a shorter one. Peek shows the count and the first
 * card's edge; near-full leaves a strip of map for the switch row and the credit.
 */
export function sheetSnaps(stage: number, screen: number, title: number): Record<Snap, number> {
  const peek = 104
  const band = screen >= 812 ? 0.455 : 0.405
  const half = Math.round(
    Math.max(peek, Math.min(Math.max(title, 160), 236, stage - screen * band)),
  )
  return { peek, half, full: Math.max(half, stage - 88) }
}

const onPhone = (change: () => void) => {
  const media = window.matchMedia(PHONE)
  media.addEventListener("change", change)
  return () => media.removeEventListener("change", change)
}
const noSubscription = () => () => {}
const readKept = () => {
  try {
    return sessionStorage.getItem(STORE)
  } catch {
    return null
  }
}
const remember = (view: View) => {
  try {
    sessionStorage.setItem(STORE, view)
  } catch {} // private mode: the link still holds it
}

export function ResultsShell({
  head,
  list,
  map,
  query,
}: {
  head: ReactNode
  list: ReactNode
  /** The map slot, or nothing when no result has a public position (then phones get the plain list). */
  map: ReactNode
  query: DiscoveryQuery
}) {
  const stage = useRef<HTMLDivElement>(null)
  const listEl = useRef<HTMLDivElement>(null)
  const sizes = useRef<Record<Snap, number> | null>(null)
  const drag = useRef<{ id: number; y0: number; h0: number; t: number[][]; moved: boolean } | null>(
    null,
  )
  const dragged = useRef(false) // the click that ends a drag is not a tap
  const phone = useSyncExternalStore(
    onPhone,
    () => window.matchMedia(PHONE).matches,
    () => false,
  )
  // The view: the visitor's choice, else the link's, else the session's last (COMPONENT-STATES §3a).
  const kept = useSyncExternalStore(noSubscription, readKept, () => null)
  const [chosen, setChosen] = useState<Snap | null>(null)
  const snap: Snap =
    chosen ?? (query.view === "list" || (!query.view && kept === "list") ? "full" : "half")
  const shell = phone && Boolean(map)

  /** Moves the sheet; at near-full the view is the list, in the link and the session. */
  const settle = (next: Snap) => {
    setChosen(next)
    const view: View = next === "full" ? "list" : "map"
    remember(view)
    // The link changes in place (no new search): the map, the results and the history entry stay.
    const href = exploreHref({ ...query, view: view === "list" ? "list" : undefined })
    if (href !== window.location.pathname + window.location.search)
      window.history.replaceState(window.history.state, "", href)
  }

  // Phones: the shell fills the screen below where it starts; the snaps follow its height.
  useLayoutEffect(() => {
    const el = stage.current!
    const media = window.matchMedia(PHONE)
    const fit = () => {
      if (!media.matches) {
        sizes.current = null
        el.style.removeProperty("--shell-h")
        el.style.removeProperty("--sheet-half")
        return
      }
      const height = Math.max(
        320,
        window.innerHeight - (el.getBoundingClientRect().top + window.scrollY),
      )
      // Where the first card's title ends, measured from the sheet's top as if the list were not scrolled.
      const sheet = el.querySelector<HTMLElement>("[data-sheet]")!
      const box = listEl.current
      const first = box?.querySelector("h3")
      const title = first
        ? first.getBoundingClientRect().bottom -
          sheet.getBoundingClientRect().top +
          box!.scrollTop +
          8
        : 0
      sizes.current = sheetSnaps(height, window.innerHeight, title)
      el.style.setProperty("--shell-h", `${height}px`)
      el.style.setProperty("--sheet-half", `${sizes.current.half}px`)
      const at = el.dataset.snap as Snap | undefined
      if (at) el.style.setProperty("--sheet-h", `${sizes.current[at]}px`)
    }
    fit()
    // Again when the page above it changes (the filters once the page runs, a notice) and on resize and rotation.
    const watch = new ResizeObserver(fit)
    watch.observe(document.body)
    window.addEventListener("resize", fit)
    return () => {
      watch.disconnect()
      window.removeEventListener("resize", fit)
    }
  }, [])

  useLayoutEffect(() => {
    const el = stage.current!
    if (shell && sizes.current) el.style.setProperty("--sheet-h", `${sizes.current[snap]}px`)
    else el.style.removeProperty("--sheet-h")
  }, [shell, snap, phone])

  // A marker tapped on the map (atlas-map.tsx, which also scrolls its card into the list): at least half.
  useEffect(() => {
    const el = stage.current!
    const raise = () => setChosen((c) => (c === "peek" ? "half" : c))
    el.addEventListener("atlas:select", raise)
    return () => el.removeEventListener("atlas:select", raise)
  }, [])

  // A drag on the sheet never scrolls the page: only a list that can scroll takes it (COMPONENT-STATES §3a).
  useEffect(() => {
    const el = stage.current!
    const guard = (e: TouchEvent) => {
      if (!sizes.current || !e.cancelable) return
      const box = listEl.current
      const inList = box?.contains(e.target as Node)
      if (!(inList && box!.scrollHeight > box!.clientHeight)) e.preventDefault()
    }
    const sheet = el.querySelector<HTMLElement>("[data-sheet]")!
    sheet.addEventListener("touchmove", guard, { passive: false })
    return () => sheet.removeEventListener("touchmove", guard)
  }, [])

  const onDown = (e: PointerEvent<HTMLElement>) => {
    if (!sizes.current || e.button > 0) return
    if ((e.target as Element).closest("a, select, input, summary, button:not([data-handle])"))
      return
    drag.current = {
      id: e.pointerId,
      y0: e.clientY,
      h0: sizes.current[snap],
      t: [[e.timeStamp, e.clientY]],
      moved: false,
    }
  }
  const onMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    const s = sizes.current
    if (!d || !s || e.pointerId !== d.id) return
    const dy = e.clientY - d.y0
    if (!d.moved) {
      if (Math.abs(dy) < 6) return
      d.moved = true
      e.currentTarget.setPointerCapture(e.pointerId)
      stage.current!.dataset.dragging = ""
    }
    stage.current!.style.setProperty(
      "--sheet-h",
      `${Math.max(s.peek, Math.min(s.full, d.h0 - dy))}px`,
    )
    d.t.push([e.timeStamp, e.clientY])
    if (d.t.length > 6) d.t.shift()
  }
  const onUp = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    const s = sizes.current
    if (!d || !s || e.pointerId !== d.id) return
    drag.current = null
    if (!d.moved) return
    dragged.current = true
    requestAnimationFrame(() => (dragged.current = false))
    delete stage.current!.dataset.dragging
    const [t0, y0] = d.t[0]!
    const [t1, y1] = d.t.at(-1)!
    const speed = (y1! - y0!) / Math.max(1, t1! - t0!) // px per ms, down is positive
    const height = Math.max(s.peek, Math.min(s.full, d.h0 - (e.clientY - d.y0)))
    // A flick goes to the next snap its way; otherwise the nearest.
    settle(
      Math.abs(speed) > 0.45
        ? speed < 0
          ? (ORDER.find((k) => s[k] > height + 4) ?? "full")
          : ([...ORDER].reverse().find((k) => s[k] < height - 4) ?? "peek")
        : ORDER.reduce((a, k) => (Math.abs(s[k] - height) < Math.abs(s[a] - height) ? k : a)),
    )
  }
  const zone = {
    onPointerDown: onDown,
    onPointerMove: onMove,
    onPointerUp: onUp,
    onPointerCancel: onUp,
  }

  return (
    <div
      ref={stage}
      data-snap={shell ? snap : undefined}
      className={cn(
        "results-shell grid gap-6 [grid-template-areas:'head'_'map'_'list'] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:[grid-template-areas:'head_map'_'list_map']",
        map &&
          "max-md:relative max-md:-mx-(--margin) max-md:block max-md:h-[var(--shell-h,calc(100dvh-12rem))] max-md:overflow-hidden",
      )}
    >
      {shell ? (
        <SegmentedControl
          aria-label={m.viewLabel}
          options={[
            { value: "map", label: m.viewMap },
            { value: "list", label: m.viewList },
          ]}
          value={snap === "full" ? "list" : "map"}
          onValueChange={(view) => settle(view === "list" ? "full" : "half")}
          className="absolute top-3 left-3 z-(--z-map-controls) shadow-e1"
        />
      ) : null}
      <div
        data-sheet
        className={cn(
          "md:contents",
          map &&
            "max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:z-(--z-sheet) max-md:flex max-md:h-[var(--sheet-h,50%)] max-md:flex-col max-md:rounded-t-(--r-sheet) max-md:border-t max-md:border-line max-md:bg-background max-md:shadow-e1 max-md:transition-[height] max-md:duration-(--t-base) max-md:ease-(--ease) in-data-dragging:transition-none",
        )}
      >
        {shell ? (
          <button
            type="button"
            data-handle
            aria-label={m.resizeResults}
            aria-controls={LIST}
            aria-expanded={snap === "full"}
            className="absolute top-0 left-1/2 z-10 grid h-11 w-24 -translate-x-1/2 touch-none place-items-start justify-center pt-2"
            onClick={() => {
              if (!dragged.current) settle(ORDER[(ORDER.indexOf(snap) + 1) % ORDER.length]!)
            }}
            onKeyDown={(e) => {
              const i = ORDER.indexOf(snap)
              const next =
                e.key === "ArrowUp"
                  ? ORDER[i + 1]
                  : e.key === "ArrowDown"
                    ? ORDER[i - 1]
                    : undefined
              if (!next) return
              e.preventDefault()
              settle(next)
            }}
            {...zone}
          >
            <span aria-hidden="true" className="h-1 w-9 rounded-full bg-line" />
          </button>
        ) : null}
        <div
          className={cn(
            "[grid-area:head]",
            map && "max-md:touch-none max-md:px-4 max-md:pt-6 max-md:pb-2",
          )}
          {...(shell ? zone : {})}
        >
          {head}
        </div>
        <div
          ref={listEl}
          id={LIST}
          className={cn(
            "[grid-area:list]",
            map &&
              "max-md:min-h-0 max-md:flex-1 max-md:overflow-y-auto max-md:overscroll-contain max-md:px-4 max-md:pt-2 max-md:pb-6",
          )}
        >
          {list}
        </div>
      </div>
      {map}
    </div>
  )
}
