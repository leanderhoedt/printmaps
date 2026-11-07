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
import type { DiscoveryQuery, View } from "@/lib/discovery/query"
import { PHONE, RESULTS_LIST, SELECT_EVENT, SHEET_HALF } from "@/lib/map/shell"
import { messages } from "@/lib/messages"
import { cn } from "@/lib/utils"

/*
 * The Explore results (ticket 28, D-026, COMPONENT-STATES §3a). From md the page's grid lays out the head, the list and
 * the map; the sheet wrapper is `display: contents` there. On phones, once the page runs and with a map: a shell that
 * fills the rest of the first screen, the live map behind a results sheet with three snaps (peek: the count and the
 * first card's edge; half, the default: one card; near-full, over a strip of map). The handle and the sheet's head drag
 * it, a flick going on to the next snap; the handle "Resize results" also cycles on tap, Enter or Space and moves with
 * the arrow keys. The Map | List switch floats on the map: List raises the sheet to near-full, Map brings it back to
 * half. The view goes in the link (`view=list`) and in session memory, which a link naming its view overrides; the map
 * is never made again. The list scrolls without moving the map or the page. A marker tapped on the map raises the sheet
 * to at least half and brings its card to the top of the list. Without JavaScript phones get the plain list (the page's
 * <noscript> style), and when the map fails the sheet stands near-full under the "Map unavailable" note (globals.css).
 */
const m = messages.explore
const SNAPS = ["peek", "half", "full"] as const
type Snap = (typeof SNAPS)[number]
const STORE = "atlas-view"
/** A strip of map at near-full: the Map | List row and the credit stay visible above the sheet. */
const STRIP = 88
/** The map band's least share of the screen at half: 45% from 812px tall, 40% at 700px and below (§3a), with a margin. */
const bandShare = (screen: number) => (screen >= 812 ? 0.455 : 0.405)

/** Where the list's first item (a card, or an empty state) sits, in px below the sheet's top, the list not scrolled. */
export type FirstItem = { top: number; bottom: number }

/**
 * The sheet's heights in px, for a shell `stage` px tall on a screen `screen` px tall (COMPONENT-STATES §3a). Peek shows
 * the count and the first card's top edge; half shows that card (or the empty state's actions) whole where the map band
 * keeps its share, and always a little more than peek; near-full leaves the strip of map.
 */
export function sheetSnaps(stage: number, screen: number, first: FirstItem): Record<Snap, number> {
  // The map band's share wins: on a short screen peek and half may stop short of the card (the count shows).
  const most = stage - screen * bandShare(screen)
  const peek = Math.round(Math.min(Math.max(96, first.top + 24), most))
  const half = Math.round(Math.max(peek, Math.min(Math.max(first.bottom + 8, peek + 64), most)))
  return { peek, half, full: Math.max(half, stage - STRIP) }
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
/** Puts the view in the current link, in place: `view=list` at near-full, none otherwise (no new search). */
const writeView = (list: boolean) => {
  const url = new URL(window.location.href)
  if (list) url.searchParams.set("view", "list")
  else url.searchParams.delete("view")
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url)
}
const remember = (view: View) => {
  try {
    sessionStorage.setItem(STORE, view)
  } catch {} // private mode: the link still holds it
}

/** A pointer drag on the handle or the head: where it started and its last few positions, for the flick. */
type Drag = {
  pointer: number
  startY: number
  startHeight: number
  trail: [number, number][]
  moved: boolean
}

export function ResultsShell({
  head,
  list,
  map,
  view,
  query,
}: {
  head: ReactNode
  list: ReactNode
  /** The map slot, or nothing when no result has a public position (then phones get the plain list). */
  map: ReactNode
  /** The view the link names, if it names one. */
  view?: View
  /** The search: a new one is a navigation, after which the link gets the view on screen again. */
  query: DiscoveryQuery
}) {
  const stage = useRef<HTMLDivElement>(null)
  const listEl = useRef<HTMLDivElement>(null)
  const sizes = useRef<Record<Snap, number> | null>(null)
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false) // the click that ends a drag is not a tap
  const phone = useSyncExternalStore(
    onPhone,
    () => window.matchMedia(PHONE).matches,
    () => false,
  )
  // The view: the visitor's choice, else the link's, else the session's last (COMPONENT-STATES §3a).
  const kept = useSyncExternalStore(noSubscription, readKept, () => null)
  const [chosen, setChosen] = useState<Snap | null>(null)
  const snap: Snap = chosen ?? (view === "list" || (!view && kept === "list") ? "full" : "half")
  const hasMap = Boolean(map)
  const shell = phone && hasMap

  /** Moves the sheet; at near-full the view is the list, in the link and the session. */
  const settle = (next: Snap) => {
    setChosen(next)
    remember(next === "full" ? "list" : "map")
    writeView(next === "full")
  }

  // The page builds its links without the view (so none brings back an old one); after each navigation (a pan, a sort,
  // a page) and a view restored from the session, the link gets the view on screen.
  useEffect(() => {
    if (shell) writeView(snap === "full")
  }, [query, shell, snap])

  // Phones: the shell fills the screen below where it starts; the snaps follow its height and the first card.
  useLayoutEffect(() => {
    const el = stage.current!
    const media = window.matchMedia(PHONE)
    const fit = () => {
      if (!media.matches || !hasMap) {
        sizes.current = null
        for (const name of ["--shell-h", "--sheet-h", SHEET_HALF]) el.style.removeProperty(name)
        return
      }
      const height = Math.max(
        320,
        window.innerHeight - (el.getBoundingClientRect().top + window.scrollY),
      )
      const sheet = el.querySelector<HTMLElement>("[data-sheet]")!.getBoundingClientRect().top
      const box = listEl.current!
      // The first card, or what an empty view shows instead (its Zoom out and Show all).
      const first = (
        box.querySelector("[data-shop-card]") ??
        box.firstElementChild?.firstElementChild ??
        box
      ).getBoundingClientRect()
      const below = (y: number) => y - sheet + box.scrollTop
      sizes.current = sheetSnaps(height, window.innerHeight, {
        top: below(first.top),
        bottom: below(first.bottom),
      })
      el.style.setProperty("--shell-h", `${height}px`)
      el.style.setProperty(SHEET_HALF, `${sizes.current.half}px`)
      // Narrow or short screens keep the zoom in the switch row at every snap (§3a "Controls").
      el.toggleAttribute("data-compact", window.innerWidth < 375 || window.innerHeight < 700)
      const at = el.dataset.snap as Snap | undefined
      if (at) el.style.setProperty("--sheet-h", `${sizes.current[at]}px`)
    }
    fit()
    // Again on resize and rotation, and when what sits above the shell changes (the filters once the page runs, a
    // notice): those are watched rather than the page, which the shell's own height would change.
    const watch = new ResizeObserver(fit)
    for (let n = el.closest("section")?.previousElementSibling; n; n = n.previousElementSibling)
      watch.observe(n)
    window.addEventListener("resize", fit)
    return () => {
      watch.disconnect()
      window.removeEventListener("resize", fit)
    }
    // Once per screen, not per search: the map frames each view with the same sheet (atlas-map.tsx).
  }, [hasMap])

  useLayoutEffect(() => {
    const el = stage.current!
    if (shell && sizes.current) el.style.setProperty("--sheet-h", `${sizes.current[snap]}px`)
  }, [shell, snap])

  // A marker tapped on the map (atlas-map.tsx): at least half, its card at the top of the list.
  useEffect(() => {
    const el = stage.current!
    const onSelect = (e: Event) => {
      if (!el.dataset.snap) return
      setChosen((c) => (c === "peek" ? "half" : c))
      const box = listEl.current!
      const card = box.querySelector(
        `[data-shop-card="${CSS.escape(String((e as CustomEvent).detail))}"]`,
      )
      if (card)
        box.scrollTo({
          top:
            box.scrollTop + card.getBoundingClientRect().top - box.getBoundingClientRect().top - 8,
        })
    }
    el.addEventListener(SELECT_EVENT, onSelect)
    return () => el.removeEventListener(SELECT_EVENT, onSelect)
  }, [])

  // In the shell a drag on the sheet never scrolls the page: only a list that can scroll takes it (§3a).
  useEffect(() => {
    const el = stage.current!
    const sheet = el.querySelector<HTMLElement>("[data-sheet]")!
    const guard = (e: TouchEvent) => {
      if (!el.dataset.snap || !e.cancelable) return
      const box = listEl.current!
      if (!(box.contains(e.target as Node) && box.scrollHeight > box.clientHeight))
        e.preventDefault()
    }
    sheet.addEventListener("touchmove", guard, { passive: false })
    return () => sheet.removeEventListener("touchmove", guard)
  }, [])

  const onDown = (e: PointerEvent<HTMLElement>) => {
    if (!sizes.current || e.button > 0 || stage.current!.querySelector('[data-state="failed"]'))
      return
    if ((e.target as Element).closest("a, select, input, summary, button:not([data-handle])"))
      return
    drag.current = {
      pointer: e.pointerId,
      startY: e.clientY,
      startHeight: sizes.current[snap],
      trail: [[e.timeStamp, e.clientY]],
      moved: false,
    }
  }
  const heightAt = (d: Drag, y: number, s: Record<Snap, number>) =>
    Math.max(s.peek, Math.min(s.full, d.startHeight - (y - d.startY)))
  const onMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    const s = sizes.current
    if (!d || !s || e.pointerId !== d.pointer) return
    if (!d.moved) {
      if (Math.abs(e.clientY - d.startY) < 6) return
      d.moved = true
      e.currentTarget.setPointerCapture(e.pointerId)
      stage.current!.dataset.dragging = ""
    }
    stage.current!.style.setProperty("--sheet-h", `${heightAt(d, e.clientY, s)}px`)
    d.trail.push([e.timeStamp, e.clientY])
    if (d.trail.length > 6) d.trail.shift()
  }
  const onUp = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current
    const s = sizes.current
    if (!d || !s || e.pointerId !== d.pointer) return
    drag.current = null
    if (!d.moved) return
    dragged.current = true
    requestAnimationFrame(() => (dragged.current = false))
    delete stage.current!.dataset.dragging
    const [t0, y0] = d.trail[0]!
    const [t1, y1] = d.trail.at(-1)!
    const speed = (y1 - y0) / Math.max(1, t1 - t0) // px per ms, down is positive
    const height = heightAt(d, e.clientY, s)
    // A flick goes to the next snap its way; otherwise the nearest.
    settle(
      Math.abs(speed) > 0.45
        ? speed < 0
          ? (SNAPS.find((k) => s[k] > height + 4) ?? "full")
          : ([...SNAPS].reverse().find((k) => s[k] < height - 4) ?? "peek")
        : SNAPS.reduce((a, k) => (Math.abs(s[k] - height) < Math.abs(s[a] - height) ? k : a)),
    )
  }
  const dragZone = {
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
          data-view-switch
          aria-label={m.viewLabel}
          options={[
            { value: "map", label: m.viewMap },
            { value: "list", label: m.viewList },
          ]}
          value={snap === "full" ? "list" : "map"}
          onValueChange={(next) => settle(next === "list" ? "full" : "half")}
          className="absolute top-3 left-3 z-(--z-map-controls) shadow-e1"
        />
      ) : null}
      <div
        data-sheet
        className={cn(
          "md:contents",
          map &&
            "max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:z-(--z-sheet) max-md:flex max-md:h-[var(--sheet-h,50%)] max-md:flex-col max-md:rounded-t-xl max-md:border-t max-md:border-line max-md:bg-background max-md:pb-[env(safe-area-inset-bottom)] max-md:shadow-e1 max-md:transition-[height] max-md:duration-(--t-base) max-md:ease-atlas in-data-dragging:transition-none",
        )}
      >
        {shell ? (
          <>
            <button
              type="button"
              data-handle
              aria-label={m.resizeResults}
              aria-controls={RESULTS_LIST}
              aria-expanded={snap === "full"}
              aria-describedby="sheet-state sheet-keys"
              className="absolute top-0 left-1/2 z-10 grid h-11 w-24 -translate-x-1/2 touch-none place-items-start justify-center pt-2"
              onClick={() => {
                if (!dragged.current) settle(SNAPS[(SNAPS.indexOf(snap) + 1) % SNAPS.length]!)
              }}
              onKeyDown={(e) => {
                const i = SNAPS.indexOf(snap)
                const next =
                  e.key === "ArrowUp"
                    ? SNAPS[i + 1]
                    : e.key === "ArrowDown"
                      ? SNAPS[i - 1]
                      : undefined
                if (!next) return
                e.preventDefault()
                settle(next)
              }}
              {...dragZone}
            >
              <span aria-hidden="true" className="h-1 w-9 rounded-full bg-muted-foreground" />
            </button>
            {/* The handle's state, said once per settle, and how to move it. */}
            <span id="sheet-state" aria-live="polite" className="sr-only">
              {m.sheetAt[snap]}
            </span>
            <span id="sheet-keys" className="sr-only">
              {m.sheetKeys}
            </span>
          </>
        ) : null}
        <div
          className={cn(
            "[grid-area:head]",
            map && "max-md:px-4 max-md:pt-6 max-md:pb-2",
            shell && "touch-none",
          )}
          {...(shell ? dragZone : {})}
        >
          {head}
        </div>
        <div
          ref={listEl}
          id={RESULTS_LIST}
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
