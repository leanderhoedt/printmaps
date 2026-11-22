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
import {
  LANDSCAPE,
  PHONE,
  replaceParam,
  RESULTS_LIST,
  scrollListTo,
  SELECT_EVENT,
  SHEET_HALF,
} from "@/lib/map/shell"
import exploreMessages from "@/messages/en/explore.json"
import { cn } from "@/lib/utils"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages }

/*
 * The Explore results (ticket 28, D-026, COMPONENT-STATES §3a). From md the page's grid lays out the head, the list and
 * the map; the sheet wrapper is `display: contents` there. On phones, once the page runs and with a map: a shell that
 * fills the rest of the first screen, the live map behind a results sheet with three snaps (peek: the count and the
 * first card's edge; half, the default: one card; near-full, over a strip of map). The handle and the sheet's head drag
 * it, a flick going on to the next snap; the handle "Resize results" also cycles on tap, Enter or Space and moves with
 * the arrow keys. The Map | List switch floats on the map: List raises the sheet to near-full, Map brings it back to
 * half. The view goes in the link (`view=list`) and in the page's memory, so the visit's next navigations keep it (a
 * link naming its view overrides it); a page load starts from its link alone, so the server's layout is the one that
 * stays (R-103). The map is never made again. The list scrolls without moving the map or the page. A marker tapped on the map raises the sheet
 * to at least half and brings its card to the top of the list. Without JavaScript phones get the plain list (the page's
 * <noscript> style), and when the map fails the sheet stands near-full under the "Map unavailable" note (globals.css).
 *
 * Landscape phones (D-031, ticket 34): the side panel instead, laid out by globals.css from the first paint (ticket
 * 103): the results on the left, the live map on the right, the same map instance as in portrait, so a rotation keeps
 * the camera, the selection, the filters and the search. The Map | List switch expands either side, and pressing it
 * again returns to both. When the panel cannot show the count and the first card down to its capability and provision,
 * or the map would keep less than 150px clear, it opens the full map and the switch moves between full views (D-031
 * refinement 10).
 */
const m = messages.explore
const SNAPS = ["peek", "half", "full"] as const
type Snap = (typeof SNAPS)[number]
/** A strip of map at near-full: the Map | List row and the credit stay visible above the sheet. */
export const STRIP = 88 // app/globals.css [data-list-link] too
/** The map band's least share of the screen at half: 45% from 812px tall, 40% at 700px and below (§3a), with a margin. */
export const bandShare = (screen: number) => (screen >= 812 ? 0.455 : 0.405) // app/globals.css --map-band too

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

const watchMedia = (query: string) => (change: () => void) => {
  const media = window.matchMedia(query)
  media.addEventListener("change", change)
  return () => media.removeEventListener("change", change)
}
const onPhone = watchMedia(PHONE)
const onLand = watchMedia(LANDSCAPE)
/** The landscape views: both sides (the split), the full map or the full list. */
type LandView = "both" | "map" | "list"
const noSubscription = () => () => {}
/**
 * The view on show, for the visit's next client navigations (ticket 91). Page memory, not the session's storage: a page
 * load (a fresh link, a reload, a new tab) starts empty, as the server's layout does, so nothing switches after the
 * first paint (R-103). A full-page search keeps the view through its link (search-form.tsx).
 */
let keptView: View | null = null
const readKept = () => keptView
const remember = (view: View) => {
  keptView = view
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
  layout = "explore",
}: {
  head: ReactNode
  list: ReactNode
  /** The map slot, or nothing when no result has a public position (then phones get the plain list). */
  map: ReactNode
  /** The view the link names, if it names one. */
  view?: View
  /** The search: a new one is a navigation, after which the link gets the view on screen again. */
  query: DiscoveryQuery
  /**
   * "landing" (ticket 35): the shells only, on phones in either orientation; from md (not landscape) the page shows
   * the map as it lays it out, and the head and the list stay hidden.
   */
  layout?: "explore" | "landing"
}) {
  const stage = useRef<HTMLDivElement>(null)
  const listEl = useRef<HTMLDivElement>(null)
  const sizes = useRef<Record<Snap, number> | null>(null)
  const drag = useRef<Drag | null>(null)
  const dragged = useRef(false) // the click that ends a drag is not a tap
  /** What the landscape split needs, measured there and remembered for the full views (D-031 refinement 10). */
  const landDims = useRef({ head: 46, card: 100 })
  const phone = useSyncExternalStore(
    onPhone,
    () => window.matchMedia(PHONE).matches,
    () => false,
  )
  const land = useSyncExternalStore(
    onLand,
    () => window.matchMedia(LANDSCAPE).matches,
    () => false,
  )
  // The view: the visitor's choice, else the link's, else the one on show before this client navigation
  // (COMPONENT-STATES §3a). The landing always opens at half (ticket 35): its view stays on the page, never in its link
  // or the memory Explore reads.
  const persist = layout === "explore"
  const kept = useSyncExternalStore(noSubscription, readKept, () => null)
  const [chosen, setChosen] = useState<Snap | null>(null)
  const listed = persist && (view === "list" || (!view && kept === "list"))
  /** Puts the view in the link and the page's memory (Explore only). */
  const keep = (asList: boolean) => {
    if (!persist) return
    remember(asList ? "list" : "map")
    replaceParam("view", asList ? "list" : null)
  }
  const snap: Snap = chosen ?? (listed ? "full" : "half")
  const hasMap = Boolean(map)
  const shell = phone && hasMap
  const split = land && hasMap
  const [landChosen, setLandChosen] = useState<LandView | null>(null)
  const [cramped, setCramped] = useState(false)
  // Ticket 101: until the first measurement has been drawn, the sheet takes its height at once: from the server's
  // layout to the measured one is a correction, not a move to animate.
  const [measured, setMeasured] = useState(false)
  const wanted: LandView = landChosen ?? (listed ? "list" : "both")
  const landView: LandView = cramped && wanted === "both" ? "map" : wanted
  /** In landscape: pressing the side on show alone returns to both (unless there is no room for both). */
  const chooseLand = (next: "map" | "list") => {
    const target: LandView = landView === next && !cramped ? "both" : next
    setLandChosen(target)
    keep(target === "list")
  }

  /** Moves the sheet; at near-full the view is the list, in the link and the page's memory. */
  const settle = (next: Snap) => {
    setChosen(next)
    keep(next === "full")
  }

  // The page builds its links without the view (so none brings back an old one); after each navigation (a pan, a sort,
  // a page) and a view kept from the last one, the link gets the view on screen. The page's memory keeps it too, a view
  // a link named included, so Show more and the next search keep it (ticket 91).
  useEffect(() => {
    if (!persist || !(split || shell)) return
    const asList = split ? landView === "list" : snap === "full"
    replaceParam("view", asList ? "list" : null)
    remember(asList ? "list" : "map")
  }, [persist, query, shell, snap, split, landView])

  // Phones: the shell fills the screen below where it starts; the snaps follow its height and the first card.
  useLayoutEffect(() => {
    const el = stage.current!
    const media = window.matchMedia(PHONE)
    const landMedia = window.matchMedia(LANDSCAPE)
    const fitLand = () => {
      const height = Math.max(
        200,
        window.innerHeight - (el.getBoundingClientRect().top + window.scrollY),
      )
      el.style.setProperty("--shell-h", `${height}px`)
      // The panel starts below what heads it: the search row (on the landing with the H1), then a notice (globals.css).
      const main = el.closest("main")
      const searchH = main?.querySelector<HTMLElement>("[data-shell-search]")?.offsetHeight ?? 64
      const panelTop =
        searchH + (main?.querySelector<HTMLElement>("[data-notice-band]")?.offsetHeight ?? 0)
      main?.style.setProperty("--band-top", `${searchH}px`)
      main?.style.setProperty("--panel-top", `${panelTop}px`)
      const box = listEl.current!
      const insetB = Math.max(0, parseFloat(getComputedStyle(box).paddingBottom) - 8)
      const dims = landDims.current
      // Measured in the split panel (compact cards), kept for the full views.
      if (el.dataset.view === "both") {
        const head = el.querySelector<HTMLElement>("[data-shell-head]")
        if (head) dims.head = head.offsetHeight - panelTop
        const card = box.querySelector<HTMLElement>("[data-shop-card]")
        // Down to the first capability and its provision, or the line saying none is known.
        const line = card?.querySelector(
          "[data-capabilities] > li > :first-child, [data-capabilities-missing]",
        )
        if (card)
          dims.card = Math.round(
            (line ?? card).getBoundingClientRect().bottom - card.getBoundingClientRect().top + 8,
          )
      }
      // The map's clear height, measured as the D-031 prototype does: below the switch with a marker's body (28px),
      // above the credit (as tall as it wraps) with 4px of air; atlas-map.tsx frames markers there.
      const views = el.querySelector<HTMLElement>("[data-view-switch]")
      const credit = el.querySelector<HTMLElement>(".maplibregl-ctrl-attrib")
      const mapBox =
        height -
        (views?.offsetHeight ? views.offsetTop + views.offsetHeight : 54) -
        28 -
        (credit?.offsetHeight || 20) -
        insetB -
        4
      // globals.css repeats these sums for the first paint (the cramped @container queries): keep them together.
      // A notice is left out, as the prototype's: it shows only beside the panel's list, so counting it would flip the
      // view each time the full map hides it.
      setCramped(height - searchH - dims.head - 16 - insetB < dims.card || mapBox < 150)
    }
    const fit = () => {
      if (landMedia.matches && hasMap) {
        sizes.current = null
        for (const name of ["--sheet-h", SHEET_HALF]) el.style.removeProperty(name)
        fitLand()
        return
      }
      const main = el.closest("main")
      for (const name of ["--band-top", "--panel-top"]) main?.style.removeProperty(name)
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
    // No sheet to measure (wider screens, landscape, no map): nothing to animate from either.
    const frame = media.matches && hasMap ? 0 : requestAnimationFrame(() => setMeasured(true))
    // Again on resize and rotation, and when what sits above the shell changes (the filters once the page runs, a
    // notice): those are watched rather than the page, which the shell's own height would change.
    const watch = new ResizeObserver(fit)
    const observeAbove = () => {
      for (let n = el.closest("section")?.previousElementSibling; n; n = n.previousElementSibling)
        watch.observe(n)
      // The search row itself, which the landscape landing lays out over a section of no height.
      const search = el.closest("main")?.querySelector("[data-shell-search]")
      if (search) watch.observe(search)
    }
    observeAbove()
    // A notice a client navigation adds or removes above the shell (the shell outlives searches): watched too.
    const added = new MutationObserver(() => {
      observeAbove()
      fit()
    })
    const main = el.closest("main")
    if (main) added.observe(main, { childList: true })
    window.addEventListener("resize", fit)
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
      added.disconnect()
      window.removeEventListener("resize", fit)
    }
    // Once per screen, not per search: the map frames each view with the same sheet (atlas-map.tsx). Again when the
    // landscape panel arrives, which is measured in its split view.
  }, [hasMap, split])

  useLayoutEffect(() => {
    const el = stage.current!
    if (!shell || !sizes.current) return
    el.style.setProperty("--sheet-h", `${sizes.current[snap]}px`)
    // The first measured height is drawn without the transition; later snaps animate (ticket 101).
    const frame = requestAnimationFrame(() => setMeasured(true))
    return () => cancelAnimationFrame(frame)
  }, [shell, snap])

  // A marker tapped on the map (atlas-map.tsx): at least half, its card at the top of the list (in landscape, the
  // panel's list when it shows).
  useEffect(() => {
    const el = stage.current!
    const onSelect = (e: Event) => {
      if (!el.dataset.snap && el.dataset.view !== "both") return
      if (el.dataset.snap) setChosen((c) => (c === "peek" ? "half" : c))
      const box = listEl.current!
      const card = box.querySelector(
        `[data-shop-card="${CSS.escape(String((e as CustomEvent).detail))}"]`,
      )
      if (card) scrollListTo(box, card)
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
      data-measuring={measured ? undefined : ""}
      // A link that names the list opens the sheet near-full: the server lays it out so (ticket 101).
      data-list-link={view === "list" && persist ? "" : undefined}
      // Ticket 103: the server marks a shell with a map, so globals.css lays out the landscape panel from the first
      // paint whenever scripts run; `data-land` says the page has taken it over.
      data-has-map={hasMap ? "" : undefined}
      data-land={split ? "" : undefined}
      data-view={split ? landView : undefined}
      data-cramped={split && cramped ? "" : undefined}
      className={cn(
        "results-shell",
        layout === "explore" &&
          "grid gap-6 [grid-template-areas:'head'_'map'_'list'] lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-[auto_1fr] lg:gap-x-8 lg:[grid-template-areas:'head_map'_'list_map']",
        // From lg the landing's plate sticks within its section (ticket 23), so the shell steps out of the way.
        layout === "landing" && "lg:contents",
        map &&
          "sheet:relative sheet:-mx-(--margin) sheet:block sheet:h-[var(--shell-h,calc(100dvh-12rem))] sheet:overflow-hidden",
        split && "relative",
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
      {split ? (
        // Positioned on the map beside the search row by globals.css; neither pressed while both show.
        <SegmentedControl
          data-view-switch
          aria-label={m.viewLabel}
          options={[
            { value: "map", label: m.viewMap },
            { value: "list", label: m.viewList },
          ]}
          value={landView === "both" ? null : landView}
          onValueChange={chooseLand}
          className="shadow-e1"
        />
      ) : null}
      <div
        data-sheet
        className={cn(
          "md:contents",
          map &&
            "sheet:absolute sheet:inset-x-0 sheet:bottom-0 sheet:z-(--z-sheet) sheet:flex sheet:h-[var(--sheet-h,var(--sheet-start))] sheet:flex-col sheet:rounded-t-xl sheet:border-t sheet:border-line sheet:bg-background sheet:pb-[env(safe-area-inset-bottom)] sheet:shadow-e1 sheet:transition-[height] sheet:duration-(--t-base) sheet:ease-atlas in-data-dragging:transition-none in-data-measuring:transition-none",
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
          data-shell-head
          className={cn(
            "[grid-area:head]",
            layout === "landing" && "hidden sheet:block land:block",
            map && "sheet:px-4 sheet:pt-6 sheet:pb-2",
            shell && "touch-none",
          )}
          {...(shell ? dragZone : {})}
        >
          {head}
        </div>
        <div
          ref={listEl}
          id={RESULTS_LIST}
          data-shell-list
          className={cn(
            "[grid-area:list]",
            layout === "landing" && "hidden sheet:block land:block",
            map &&
              "sheet:min-h-0 sheet:flex-1 sheet:overflow-y-auto sheet:overscroll-contain sheet:px-4 sheet:pt-2 sheet:pb-6",
          )}
        >
          {list}
        </div>
      </div>
      {map}
    </div>
  )
}
