"use client"

import "maplibre-gl/dist/maplibre-gl.css"

import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
  type LngLatLike,
  type Offset,
} from "maplibre-gl"
import { LocateFixedIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

import {
  atlasStyle,
  DETAIL_ZOOM,
  HOME_BOUNDS,
  MAP_LABELS,
  MAP_TOKEN_VARS,
  MAP_VIEW,
  OCEAN_LABELS,
  STREET_SOURCE,
  STREET_ZOOM,
  type MapTokens,
  type Streets,
} from "@/lib/map/atlas-style"
import { sendActivity } from "@/components/activity/activity-beacon"
import type { Country } from "@/lib/countries"
import { boxKm2, CITY_LEVEL_SHARE, mapView, type Box } from "@/lib/discovery/query"
import { groupMarkers } from "@/lib/map/clusters"
import { tileFailure } from "@/lib/map/tile-failure"
import { COVER_LEFT, replaceParam, SELECT_EVENT, SHEET_HALF } from "@/lib/map/shell"
import type { MapShop } from "@/lib/map/shops"
import { format } from "@/lib/message-format"
import exploreMessages from "@/messages/en/explore.json"
import { cardTitle, underlineLink } from "@/lib/surface"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages }

// The live map (ticket 11, COMPONENT-STATES §3, the approved validation design's atlas-map.js). Loaded only on demand by
// ExploreMap. Markers are real buttons, one per result with a public position (decided on the server, ADR-0005).
// Selecting one opens its popover and marks its list card `aria-current`; pointing at or focusing a card rings its
// marker, or the cluster holding it. Overlapping markers merge into clusters that zoom to their shops, or list them
// when no zoom can part them. Every map action has a list equivalent: the card links to the same profile and website.

const m = messages.explore
const t = m.map

// MapLibre finds its worker next to its own module, which a bundle moves; the build emits the file at this URL instead.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href)

/** A provider's own style (ticket 22, DP-16) when configured: it replaces the Printed Atlas style altogether. */
const STYLE_URL = process.env.NEXT_PUBLIC_MAP_STYLE_URL
/**
 * Street tiles (ticket 22, docs/operations/MAP-TILES.md): a TileJSON URL of the Protomaps basemap schema. With it the
 * Printed Atlas style draws streets and their names from STREET_ZOOM; without it, the sheet alone.
 */
const TILES_URL = process.env.NEXT_PUBLIC_MAP_TILES_URL
/** Where the street names' glyphs are (served with the site, public/map/fonts, OFL), and the page's language. */
const streets = (): Streets | undefined =>
  TILES_URL
    ? {
        tiles: TILES_URL,
        glyphs: `${location.origin}/map/fonts/{fontstack}/{range}.pbf`,
        locale: document.documentElement.lang,
      }
    : undefined
/**
 * Ticket 104: whether this visit (the tab, until a reload) has counted a street-tile failure. Explore makes a new map for
 * each search, so a flag kept with the map would count one outage again on every search.
 */
let tileFailureCounted = false
/** List and map side by side (the lg breakpoint, app/explore/page.tsx). */
const SIDE_BY_SIDE = "(min-width: 1024px)"
/** A map narrower than this is a phone's: controls sit low and a selection is centred. */
const NARROW_MAP = 480
/** The list cards, marked by ShopCard. */
const CARD = "[data-shop-card]"
/** Groups closer than the largest cluster (48px) plus a little air, so no two buttons ever touch. */
const CLUSTER_RADIUS = 52

/**
 * What the controls cover: zoom top right on a wide map, bottom right on a narrow one; the follow toggle top left; the
 * scale and credit along the bottom. Markers are framed inside it, and it is all a view counts (COMPONENT-STATES §3).
 * In the phone shell (ticket 28) the results sheet covers the bottom at half (`sheet` px), the controls ride its edge and
 * the Map | List switch sits top left: the view is the map above the sheet at half, whatever its snap.
 */
// Right of the framing: the control column (10px margin, 44px buttons: zoom and, ticket 27, Use my location) and half a
// marker's body (14px) with air, as the prototype's `visibleBox` keeps markers left of the column.
const COLUMN = 76
const paddingFor = (narrow: boolean, sheet = 0, land = false, compact = false) =>
  land
    ? // The landscape panel (ticket 34), as the D-031 prototype frames it: below the switch row (54px) with a marker's
      // body (28px) and air (8px), left of the zoom, above the credit.
      { top: 90, right: COLUMN, bottom: 52, left: 16 }
    : sheet
      ? // The switch row, and a marker's body above its point; on compact phones the controls join that row (§3a).
        { top: 100, right: compact ? 64 : COLUMN, bottom: sheet + 48, left: 40 }
      : narrow
        ? { top: 40, right: COLUMN, bottom: 136, left: 40 }
        : { top: 104, right: COLUMN, bottom: 48, left: 48 }
type Padding = ReturnType<typeof paddingFor>
/** One finger pans in the phone shell, and in the landscape panel on a touch screen (§3a); elsewhere it scrolls the page. */
const oneFinger = ({ sheet, land }: { sheet: number; land: boolean }) =>
  sheet > 0 || (land && window.matchMedia("(pointer: coarse)").matches)
/** The part of the map the controls leave clear, as the link holds a view. */
function unobstructed(map: MapLibreMap, padding: Padding): Box {
  const { clientWidth: w, clientHeight: h } = map.getContainer()
  const nw = map.unproject([padding.left, padding.top])
  const se = map.unproject([w - padding.right, h - padding.bottom])
  return mapView([nw.lng, se.lat, se.lng, nw.lat])
}
/** ADR-0005 §5 (D-028): a city-level marker shows only while a quarter of its place is in view, as the search counts it. */
const tooClose = (shop: MapShop, viewKm2: number) =>
  shop.placeKm2 !== null && viewKm2 < CITY_LEVEL_SHARE * shop.placeKm2
/** Frames results; further out when that leaves a city-level one's place under a quarter in view (ADR-0005 §5). */
function fitResults(map: MapLibreMap, shops: MapShop[], padding: Padding) {
  map.fitBounds(boundsOf(shops), { padding, maxZoom: 12, animate: false })
  widen(map, shops, padding)
}
function widen(map: MapLibreMap, shops: MapShop[], padding: Padding) {
  const need = Math.max(0, ...shops.map((s) => (s.placeKm2 ?? 0) * CITY_LEVEL_SHARE * 1.1))
  const km2 = boxKm2(unobstructed(map, padding))
  // Each zoom level out shows four times the area.
  if (km2 < need) map.setZoom(map.getZoom() - Math.log2(need / km2) / 2)
}

const number = (shop: MapShop) => String(shop.position).padStart(2, "0")
// The name starts with the number the marker shows (WCAG 2.5.3); `aria-pressed` says whether it is selected.
const markerName = (shop: MapShop) =>
  format(t.marker, { n: number(shop), shop: shop.name, place: shop.place })
const boundsOf = (points: { lng: number; lat: number }[]) =>
  points.reduce(
    (b, p) => b.extend([p.lng, p.lat]),
    new LngLatBounds([points[0]!.lng, points[0]!.lat], [points[0]!.lng, points[0]!.lat]),
  )

function readTokens(): MapTokens {
  const style = getComputedStyle(document.documentElement)
  return Object.fromEntries(
    Object.entries(MAP_TOKEN_VARS).map(([key, name]) => [key, style.getPropertyValue(name).trim()]),
  ) as MapTokens
}

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
) => {
  const el = document.createElement(tag)
  el.className = className
  if (text !== undefined) el.textContent = text
  return el
}

/** The popover (COMPONENT-STATES §3): name, place, the city-level line, two capabilities, View profile, website. */
function popoverContent(shop: MapShop) {
  const box = element("div", "grid gap-2")
  box.append(
    element("p", cn(cardTitle, "leading-tight"), shop.name),
    element("p", "text-(length:--fs-small) text-muted-foreground", shop.place),
  )
  if (shop.approximate) box.append(element("p", "t-caption italic", m.cityLevel))
  if (shop.capabilities.length) {
    const list = element("ul", "grid gap-0.5 text-(length:--fs-small)")
    for (const label of shop.capabilities) list.append(element("li", "", label))
    box.append(list)
  }
  const actions = element(
    "p",
    "mt-1 flex flex-wrap gap-x-4 gap-y-2 text-(length:--fs-small) font-medium",
  )
  const profile = element("a", cn("text-link", underlineLink), m.viewProfile)
  profile.href = `/shops/${shop.slug}`
  profile.setAttribute(
    "aria-label",
    `${m.viewProfile} ${format(m.viewProfileSr, { shop: shop.name })}`,
  )
  actions.append(profile)
  if (shop.website) {
    const site = element("a", cn("text-link", underlineLink), m.website)
    site.href = shop.website
    site.target = "_blank"
    site.rel = "noopener noreferrer"
    site.setAttribute("aria-label", `${m.website} ${format(m.websiteSr, { shop: shop.name })}`)
    site.dataset.activity = "map" // counted by ActivityTracker (ticket 44)
    actions.append(site)
  }
  box.append(actions)
  return box
}

/**
 * A cluster no zoom can part (COMPONENT-STATES §3): its shops as a list; choosing one selects it. A long list scrolls
 * within `maxHeight` pixels, so it never runs past the map (a phone at the 25% rule's closest zoom can hold a town).
 */
function clusterListContent(shops: MapShop[], choose: (shop: MapShop) => void, maxHeight: number) {
  const box = element("div", "grid gap-2")
  box.append(
    element("p", cn(cardTitle, "leading-tight"), format(t.clusterList, { n: shops.length })),
  )
  const list = element("ul", "grid gap-1 overflow-y-auto overscroll-contain")
  list.style.maxHeight = `${maxHeight}px`
  for (const shop of shops) {
    const item = element(
      "button",
      cn("min-h-11 text-left text-link", underlineLink),
      `${number(shop)}. ${shop.name}`,
    )
    item.type = "button"
    item.setAttribute("aria-label", markerName(shop))
    item.addEventListener("click", () => choose(shop))
    const li = element("li", "")
    li.append(item)
    list.append(li)
  }
  box.append(list)
  return box
}

/**
 * Country, ocean and place names: HTML labels, so no glyph server. Decorative. The Belgian neighbourhood's names show
 * from DETAIL_ZOOM, the oceans' below it; each country with published shops is named, below DETAIL_ZOOM only where the
 * neighbourhood has its own name for it.
 */
function addLabels(map: MapLibreMap, signal: AbortSignal, published: Country[]) {
  const label = (
    text: string,
    at: LngLatLike,
    anchor: "left" | "right" | "top" | "center",
    {
      scale,
      own,
      className,
    }: { scale?: "detail" | "world"; own?: string; className?: string } = {},
  ) => {
    const el = element("span", cn("map-label", className), text)
    // A town's own name beneath its English one (owner ruling of 2026-11-09), as the street tiles do (townName), both
    // lines aligned on the side the label leaves the point from.
    if (own) {
      el.append(element("span", "map-label-own", own))
      el.style.textAlign = anchor === "left" ? "left" : anchor === "right" ? "right" : "center"
    }
    el.setAttribute("aria-hidden", "true")
    el.dataset.sheetLabel = "" // hidden from street zoom, where the tiles name places (ticket 22)
    if (scale) el.dataset.mapScale = scale // hidden at the other scale (globals.css)
    new Marker({ element: el, anchor }).setLngLat(at).addTo(map)
  }
  for (const l of MAP_LABELS) label(t.labels[l.key], l.at, "center", { scale: "detail" })
  for (const l of OCEAN_LABELS) label(t.labels[l.key], l.at, "center", { scale: "world" })
  type Points<P> = { features: { properties: P; geometry: { coordinates: [number, number] } }[] }
  const points = <P,>(url: string) =>
    fetch(url, { signal })
      .then((r) => (r.ok ? (r.json() as Promise<Points<P>>) : null))
      .then((read) => read?.features ?? [])
  points<{ name: string; side?: string; own?: string }>("/map/places.geojson")
    .then((places) => {
      for (const { properties: p, geometry } of places)
        label(
          p.name,
          geometry.coordinates,
          p.side === "left" ? "right" : p.side === "below" ? "top" : "left",
          { scale: "detail", own: p.own },
        )
    })
    .catch(() => {}) // names are decoration: without them the map still works
  if (!published.length) return
  // ponytail: no collision pass, so names of neighbouring published countries (BE with NL and LU) can overlap at the
  // widest zooms; geo-expansion ticket 09's country tags replace these names.
  const nearby = new Set<string>(MAP_LABELS.flatMap((l) => ("country" in l ? [l.country] : [])))
  points<{ cc: string }>("/map/world-labels.geojson")
    .then((labels) => {
      for (const country of published) {
        const at = labels.find((f) => f.properties.cc === country.code)?.geometry.coordinates
        if (at)
          label(country.name, at, "center", {
            scale: nearby.has(country.code) ? "world" : undefined,
            className: "uppercase",
          })
      }
    })
    .catch(() => {})
}

export function AtlasMap({
  shops,
  published,
  view,
  onState,
  onMove,
  onLocate,
}: {
  shops: MapShop[]
  /** The countries with published shops: land in front, and named (geo-expansion ticket 18). */
  published: Country[]
  /** The view the link holds, when results follow the map (ticket 20). */
  view?: Box
  onState: (state: "ready" | "failed") => void
  /**
   * Called with the new view after the visitor moves the map, however wide. True when the page follows it, so the
   * results that come back keep the camera where the visitor put it.
   */
  onMove?: (view: Box) => boolean
  /**
   * Ticket 27 (FR-012): with it, the controls offer "Use my location". The browser asks only when it is pressed; the
   * position is rounded to 2 decimals (about 1 km) here, and only the view around it, in 2 decimals, is passed on:
   * nothing more precise leaves the browser, and nothing is stored.
   */
  onLocate?: (view: Box) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  // The locate button's place among the map's controls (rendered into it below).
  const [locateEl] = useState(() => (onLocate ? document.createElement("div") : null))
  const located = useRef(onLocate)
  const [locating, setLocating] = useState(false)
  const live = useRef<MapLibreMap | null>(null)
  const [loaded, setLoaded] = useState(false)
  // The first camera comes from the first render; later views and shops reach the live map through the effects below.
  const first = useRef({ shops, view, published })
  // Whether the markers are up yet, and whether the visitor moved through history since (the link's `select=` then).
  const built = useRef(false)
  const traversed = useRef(false)
  // The link's view the camera last showed: the first one is framed as the map is made.
  const framed = useRef(view)
  // Selections are announced here (COMPONENT-STATES §3: "selection announced").
  const announcer = useRef<HTMLParagraphElement>(null)
  const moved = useRef(onMove)
  const viewNow = useRef(view)
  const fitted = useRef(false)
  const keepCamera = useRef(false)
  // What the controls and the phone shell's sheet cover, fixed when the map is made: the controls stay in their
  // corners, and the shell sizes its sheet once per screen (results-shell.tsx), so the view a pan reports is the view
  // the next results show.
  const sheetNow = useRef<() => number>(() => 0)
  const insets = useRef<() => Padding>(() => paddingFor(false))
  // A visitor's move in flight: a view from the link waits for it.
  const gesture = useRef(false)
  // What the markers carried when they were rebuilt (the results followed the map): the selected shop, the cluster
  // whose list was open, and what had focus (a marker or cluster standing for a shop, or the popover).
  const carry = useRef<{
    selected: string | null
    listed?: string[] | null
    focus?: string | "popover"
  }>({
    selected: null,
  })
  useEffect(() => {
    moved.current = onMove
    viewNow.current = view
    located.current = onLocate
  })

  // The map itself: made once for this search, kept while the visitor pans, pages, sorts or follows the map.
  useEffect(() => {
    const root = container.current
    if (!root) return
    let map: MapLibreMap
    // The phone shell's sheet at half (results-shell.tsx sets it before the map loads); 0 elsewhere. The shell always
    // has the narrow layout, whatever its width, so the credit never meets the zoom in the switch row. The landscape
    // panel (ticket 34) lies over the map's left side (ticket 103: the map never moves when the view changes), which
    // the cover keeps clear. Measured again on a rotation and when the view changes, the map kept (§3a).
    const shellOf = () => {
      const sheet = parseFloat(getComputedStyle(root).getPropertyValue(SHEET_HALF)) || 0
      const land = root.closest("[data-land]") !== null
      // Landscape keeps the wide placements: zoom top right, the credit bottom right (as the D-031 prototype).
      const narrow = !land && (root.clientWidth < NARROW_MAP || sheet > 0)
      const compact = root.closest("[data-compact]") !== null
      const padding = paddingFor(narrow, sheet, land, compact)
      padding.left += parseFloat(getComputedStyle(root).getPropertyValue(COVER_LEFT)) || 0
      return { sheet, land, narrow, padding }
    }
    const shell = shellOf()
    const { sheet, narrow, padding } = shell
    sheetNow.current = () => sheet
    insets.current = () => padding
    const codes = first.current.published.map((c) => c.code)
    // The link's view when results follow the map (ticket 20); otherwise the results, or Belgium.
    const start = first.current.view
      ? new LngLatBounds(first.current.view)
      : first.current.shops.length
        ? boundsOf(first.current.shops)
        : new LngLatBounds(MAP_VIEW)
    const home = new LngLatBounds(HOME_BOUNDS)
    const atHome = home.contains(start.getSouthWest()) && home.contains(start.getNorthEast())
    try {
      map = new MapLibreMap({
        container: root,
        style: STYLE_URL || atlasStyle(readTokens(), streets(), codes),
        bounds: start,
        fitBoundsOptions: { padding, ...(!first.current.view && { maxZoom: 12 }) },
        // Only for the first framing, and lifted below (HOME_BOUNDS).
        ...(atHome && { maxBounds: home, minZoom: DETAIL_ZOOM }),
        maxZoom: 17, // close enough to part shops a few dozen metres apart; one shared point lists instead
        attributionControl: false,
        // The page scrolls past the map: Ctrl/⌘ + wheel or two fingers move it. Not in the phone shell, which fills the
        // screen: there one finger pans (COMPONENT-STATES §3a); in the landscape panel, for touch only (a mouse keeps it).
        cooperativeGestures: !oneFinger(shell),
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        renderWorldCopies: false,
        locale: {
          "NavigationControl.ZoomIn": t.zoomIn,
          "NavigationControl.ZoomOut": t.zoomOut,
          "CooperativeGesturesHandler.WindowsHelpText": t.cooperativeWindows,
          "CooperativeGesturesHandler.MacHelpText": t.cooperativeMac,
          "CooperativeGesturesHandler.MobileHelpText": t.cooperativeTouch,
          "Popup.Close": t.closePopup,
        },
      })
    } catch {
      // No WebGL, or the library failed: the static plate and the list stay.
      onState("failed")
      return
    }
    if (!first.current.view) widen(map, first.current.shops, padding)
    // Framed: from here the map pans and zooms out to the whole flat world (geo-expansion ticket 18), which MapLibre
    // keeps within the antimeridian and the poles (renderWorldCopies is off).
    map.setMaxBounds(null)
    map.setMinZoom(null)
    map.touchZoomRotate.disableRotation()
    // The credit stays readable (COMPONENT-STATES §3): bottom right on a wide map; bottom left under the scale on a
    // narrow one, so it never crosses the map above the zoom buttons. Placed again when a rotation changes the layout.
    const zoom = new NavigationControl({ showCompass: false })
    const credit = new AttributionControl({ compact: false, customAttribution: t.attribution })
    const scale = new ScaleControl({ maxWidth: 96, unit: "metric" })
    // "Use my location" stacks with the zoom (COMPONENT-STATES §3a "Controls").
    const locateControl = locateEl && {
      onAdd: () => {
        locateEl.className = "maplibregl-ctrl maplibregl-ctrl-group"
        return locateEl
      },
      onRemove: () => locateEl.remove(),
    }
    let placedNarrow = narrow
    const place = () => {
      map.addControl(zoom, placedNarrow ? "bottom-right" : "top-right")
      if (locateControl) map.addControl(locateControl, placedNarrow ? "bottom-right" : "top-right")
      map.addControl(credit, placedNarrow ? "bottom-left" : "bottom-right")
      map.addControl(scale, "bottom-left") // added last, so it sits above the credit
    }
    place()
    let ready = false
    let failed = false
    let streetsDown = false
    // From STREET_ZOOM the street tiles name the towns themselves: the sheet's HTML labels give way, unless the tiles
    // failed this session (an outage), when the sheet keeps its names. Below DETAIL_ZOOM the world's names show.
    const zoomLabels = () => {
      root.toggleAttribute(
        "data-street-names",
        Boolean(TILES_URL) && !streetsDown && map.getZoom() >= STREET_ZOOM,
      )
      root.toggleAttribute("data-world", map.getZoom() < DETAIL_ZOOM)
      root.toggleAttribute("data-near", map.getZoom() >= DETAIL_ZOOM)
    }
    // Before the map is ready any error leaves the plate and the list; after, a base map that cannot load its data
    // (the development map's GeoJSON, J3) does too. A production style's tiles are ticket 22's to judge. A failure is
    // final: `load` can still fire after an early error (the style is inline, its data fails on the way), and must not
    // turn a failed map back into a ready one.
    map.on("error", (e) => {
      const source = (e as { sourceId?: string }).sourceId
      // Street tiles that fail (an outage, a missing tile) leave the sheet underneath: the map stays, and so does the
      // list (ticket 22).
      if (source === STREET_SOURCE) {
        // Once per map, for operations (docs/06: tile provider errors are collected): the sheet carries on. Ticket 104:
        // counted once per visit (retries, more tiles failing, a new style, another search's map), with its kind only;
        // an aborted request is not counted.
        const kind = tileFailure(e.error)
        if (!kind) return
        if (!streetsDown) console.warn("Street tiles failed:", e.error?.message)
        if (!tileFailureCounted) {
          tileFailureCounted = true
          sendActivity(["map_tiles_failed", kind])
        }
        streetsDown = true
        zoomLabels()
        return
      }
      if (!ready || (!STYLE_URL && source)) {
        failed = true
        onState("failed")
      }
    })
    map.once("load", () => {
      ready = true
      if (failed) return
      onState("ready")
      setLoaded(true)
    })
    // A visitor's own move (drag, wheel, the zoom buttons, a cluster's zoom) tells the page, which may follow it
    // (ticket 20), once it has settled, inertia included. Moves the map makes itself (fitting results or a view,
    // centring a popover) start without an original event and stay quiet: the results stay those of the link.
    map.on("movestart", (e) => (gesture.current ||= Boolean(e.originalEvent)))
    map.on("moveend", () => {
      if (!gesture.current) return
      gesture.current = false
      if (moved.current?.(unobstructed(map, insets.current()))) keepCamera.current = true
    })
    live.current = map
    const abort = new AbortController()
    if (!STYLE_URL) addLabels(map, abort.signal, first.current.published) // a production style brings its own names
    zoomLabels()
    map.on("zoom", zoomLabels)
    map.once("load", zoomLabels)

    // Dark mode follows the system: repaint the development base map with the other token set.
    const scheme = window.matchMedia("(prefers-color-scheme: dark)")
    const repaint = () => {
      if (!STYLE_URL) map.setStyle(atlasStyle(readTokens(), streets(), codes))
    }
    scheme.addEventListener("change", repaint)
    // Back and Forward bring the entry's own selection, not the one on screen.
    const onTraverse = () => (traversed.current = true)
    window.addEventListener("popstate", onTraverse)
    // A rotation between the sheet and the landscape panel (ticket 34): the same map, its framing and gestures follow
    // (one finger pans in either shell; elsewhere two fingers or Ctrl/⌘ + wheel).
    let frame = 0
    const onResize = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const next = shellOf()
        sheetNow.current = () => next.sheet
        insets.current = () => next.padding
        if (oneFinger(next)) map.cooperativeGestures.disable()
        else map.cooperativeGestures.enable()
        if (next.narrow !== placedNarrow) {
          for (const control of [zoom, credit, scale, ...(locateControl ? [locateControl] : [])])
            map.removeControl(control)
          placedNarrow = next.narrow
          place()
        }
      })
    }
    window.addEventListener("resize", onResize)
    // Ticket 103: a landscape view change (the panel shown or hidden) or the page taking the panel over changes the
    // cover over the map, not the map's size, so no resize tells the map.
    const shellEl = root.closest(".results-shell")
    const viewChange = new MutationObserver(onResize)
    if (shellEl)
      viewChange.observe(shellEl, { attributes: true, attributeFilter: ["data-view", "data-land"] })

    return () => {
      viewChange.disconnect()
      abort.abort()
      scheme.removeEventListener("change", repaint)
      window.removeEventListener("popstate", onTraverse)
      window.removeEventListener("resize", onResize)
      cancelAnimationFrame(frame)
      live.current = null
      fitted.current = false
      setLoaded(false)
      map.remove()
    }
  }, [onState, locateEl])

  // The markers of these results on the live map: rebuilt when the results change, the map stays.
  useEffect(() => {
    const map = live.current
    const root = container.current
    if (!map || !loaded || !root) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const narrow = root.clientWidth < NARROW_MAP
    const padding = insets.current()
    // New results without a view in the link (another page, another order): show them all, as a new map would. Not
    // those that follow the visitor's own move, such as zooming out past the widest view a search takes.
    const keep = keepCamera.current
    keepCamera.current = false
    if (fitted.current && !viewNow.current && !keep && shops.length) fitResults(map, shops, padding)
    fitted.current = true
    // Markers: added last to first, so where two overlap the higher-ranked one is on top.
    const markers = new Map<string, { el: HTMLButtonElement; marker: Marker; shop: MapShop }>()
    let selected: string | null = null
    for (const shop of [...shops].reverse()) {
      const el = element(
        "button",
        cn("marker map-marker", shop.approximate && "marker-approx"),
        number(shop),
      )
      el.type = "button"
      el.dataset.shopId = shop.id
      // The public position the server chose (ADR-0005), for the privacy scans in tests/e2e/map.spec.ts.
      el.dataset.lng = String(shop.lng)
      el.dataset.lat = String(shop.lat)
      el.style.display = "none" // shown by the first layout, so markers never flash overlapping before they cluster
      el.addEventListener("click", (e) => {
        e.stopPropagation()
        select(shop.id, "marker")
        // From the keyboard (a click with no pointer), focus goes into the popover; Esc brings it back here.
        if (e.detail === 0) popup?.getElement().querySelector<HTMLElement>("a")?.focus()
      })
      // A city-level label sits on its point; an exact one points at it with its notch.
      const marker = new Marker({
        element: el,
        anchor: shop.approximate ? "center" : "bottom",
        offset: shop.approximate ? [0, 0] : [0, -6],
      })
        .setLngLat([shop.lng, shop.lat])
        .addTo(map)
      el.setAttribute("aria-pressed", "false")
      el.setAttribute("aria-label", markerName(shop))
      markers.set(shop.id, { el, marker, shop })
    }

    // The popover, and the buttons it would cover stepping aside while it is open (WCAG 2.5.8).
    let popup: Popup | null = null
    let anchor: HTMLElement | undefined // the button a popover points at: never hidden by its own popover
    let frame = 0
    const covered: HTMLElement[] = []
    const uncover = () => {
      for (const el of covered.splice(0)) el.style.visibility = ""
    }
    const cover = () => {
      uncover()
      if (!popup) return
      const box = popup.getElement().getBoundingClientRect()
      for (const el of root.querySelectorAll<HTMLElement>(".map-marker, .map-cluster")) {
        if (el === anchor || el.getAttribute("aria-pressed") === "true") continue
        const r = el.getBoundingClientRect()
        const hit =
          r.width > 0 &&
          r.right > box.left - 6 &&
          r.left < box.right + 6 &&
          r.bottom > box.top - 6 &&
          r.top < box.bottom + 6
        if (hit) {
          el.style.visibility = "hidden"
          covered.push(el)
        }
      }
    }
    const closePopup = () => {
      listed = null
      if (!popup) return
      const closing = popup
      popup = null
      closing.remove()
      uncover()
    }
    /**
     * Opens a popover at `at`, `above` pixels over it; a narrow map first brings `at` to the middle, a little low,
     * unless `centre` is false (a selection kept across new results stays where the visitor put the map).
     */
    const openPopup = (
      at: LngLatLike,
      above: number,
      content: HTMLElement,
      onClose: () => void,
      from?: HTMLElement,
      centre = true,
    ) => {
      closePopup()
      anchor = from
      if (narrow && centre)
        map.easeTo({
          duration: 0,
          center: at,
          offset: [0, root.clientHeight * 0.22 - sheetNow.current() / 2], // above the sheet in the phone shell
        })
      const up: Offset = [0, -above]
      const down: Offset = [0, above]
      // A panel over the map's left side (the landscape panel, the landing's In this view): the popover keeps clear.
      const coverLeft = parseFloat(getComputedStyle(root).getPropertyValue(COVER_LEFT)) || 0
      const own = new Popup({
        closeButton: true,
        closeOnClick: false,
        focusAfterOpen: false,
        maxWidth: `${Math.min(300, root.clientWidth - coverLeft - 32)}px`, // never wider than the map shown, so it fits
        padding: { top: 0, right: 0, bottom: 0, left: coverLeft },
        anchor: narrow ? "bottom" : undefined,
        offset: {
          center: [0, 0],
          top: down,
          "top-left": down,
          "top-right": down,
          bottom: up,
          "bottom-left": up,
          "bottom-right": up,
          left: [above, 0],
          right: [-above, 0],
        },
      })
        .setLngLat(at)
        .setDOMContent(content)
        .addTo(map)
      popup = own
      // The popover's × from the keyboard: focus goes back to what it points at, as with Esc.
      own
        .getElement()
        .querySelector(".maplibregl-popup-close-button")
        ?.addEventListener("click", () =>
          requestAnimationFrame(() => (from?.isConnected ? from.focus() : undefined)),
        )
      own.on("close", () => {
        if (popup !== own) return
        popup = null
        uncover()
        onClose()
      })
      frame = requestAnimationFrame(cover)
    }

    // Clusters (COMPONENT-STATES §3 "Cluster"): markers that would overlap merge into an ink count, 32/40/48 by size.
    // Activating one zooms to its shops; where no zoom can part them (one shared point, such as a town's city-level
    // shops at its reference point) it lists them. Regrouped after every zoom and resize: screen geometry only.
    type Cluster = { marker: Marker; ids: string[]; el: HTMLButtonElement }
    const clusters: Cluster[] = []
    let listed: string[] | null = null // the shops of the cluster whose list is open
    const clusterOf = (id: string) => clusters.find((c) => c.ids.includes(id))
    /** What stands for a shop on screen: its marker, or the cluster holding it. */
    const shown = (id: string) => {
      const own = markers.get(id)
      return own && own.el.style.display !== "none" ? own.el : clusterOf(id)?.el
    }

    // "kept": the same shop again after the results followed the map; "link": the link's `select=`.
    const select = (id: string | null, from: "marker" | "list" | "map" | "kept" | "link") => {
      selected = id
      replaceParam("select", id && markers.has(id) ? id : null)
      // Said once: a selection kept across new results is not news.
      if (announcer.current && from !== "kept")
        announcer.current.textContent =
          id && markers.has(id)
            ? format(t.selected, { name: markerName(markers.get(id)!.shop) })
            : ""
      for (const [key, { el }] of markers) el.setAttribute("aria-pressed", String(key === id))
      for (const card of document.querySelectorAll<HTMLElement>(CARD))
        if (card.dataset.shopCard === id) card.setAttribute("aria-current", "true")
        else card.removeAttribute("aria-current")
      closePopup()
      const chosen = id ? markers.get(id) : undefined
      if (!chosen) return
      // The phone shell raises its sheet and brings up the card (results-shell.tsx).
      if (from === "marker" || from === "link")
        root.dispatchEvent(new CustomEvent(SELECT_EVENT, { bubbles: true, detail: id }))
      // Side by side, bring its card into view; stacked, the card is below the map and the popover has the same
      // actions, so the page stays where the visitor is looking.
      if (
        (from === "marker" || from === "list" || from === "link") &&
        window.matchMedia(SIDE_BY_SIDE).matches
      )
        document
          .querySelector(`[data-shop-card="${CSS.escape(chosen.shop.id)}"]`)
          ?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" })
      // A shop chosen from a cluster's list has no marker of its own on screen: its popover points at the cluster.
      const visible = chosen.el.style.display !== "none"
      const at = visible
        ? chosen.marker.getLngLat()
        : (clusterOf(chosen.shop.id)?.marker.getLngLat() ?? chosen.marker.getLngLat())
      const above = visible ? (chosen.shop.approximate ? 18 : 34) : 26
      openPopup(
        at,
        above,
        popoverContent(chosen.shop),
        () => select(null, "map"),
        shown(chosen.shop.id),
        from !== "kept",
      )
      // Chosen from a cluster's list, whose button just went away: focus moves into the shop's popover.
      if (from === "list") popup?.getElement().querySelector<HTMLElement>("a")?.focus()
    }

    /** A cluster's shops as a list in its popover; choosing one selects it. */
    const openList = (cluster: Cluster, centre = true) => {
      select(null, "map")
      openPopup(
        cluster.marker.getLngLat(),
        26,
        clusterListContent(
          cluster.ids.map((id) => markers.get(id)!.shop),
          (shop) => select(shop.id, "list"),
          // Three rows at least; on a narrow map the popover opens above a point brought low, so it stays short.
          narrow ? 132 : Math.max(132, root.clientHeight / 2),
        ),
        () => (listed = null), // closed by the visitor: not reopened when the results follow the map
        cluster.el,
        centre,
      )
      listed = cluster.ids
    }

    const layout = () => {
      for (const c of clusters.splice(0)) c.marker.remove()
      // A city-level marker under the 25% rule steps out, and joins no cluster.
      const km2 = boxKm2(unobstructed(map, insets.current()))
      const placed = shops.filter((shop) => {
        const out = tooClose(shop, km2)
        if (out) markers.get(shop.id)!.el.style.display = "none"
        return !out
      })
      // A selected city-level shop that steps out takes its popover with it (with the toggle off, the list keeps it).
      if (selected && !placed.some((shop) => shop.id === selected)) select(null, "map")
      const points = placed.map((shop) => ({ id: shop.id, ...map.project([shop.lng, shop.lat]) }))
      for (const ids of groupMarkers(points, CLUSTER_RADIUS)) {
        const members = ids.map((id) => markers.get(id)!)
        if (members.length === 1) {
          members[0]!.el.style.display = ""
          continue
        }
        for (const { el } of members) el.style.display = "none"
        const size =
          members.length < 4 ? "map-cluster-sm" : members.length >= 10 ? "map-cluster-lg" : ""
        const button = element("button", cn("map-cluster", size), String(members.length))
        button.type = "button"
        button.dataset.members = ids.join(" ")
        const names = members
          .slice(0, 3)
          .map((x) => x.shop.name)
          .join(", ")
        button.setAttribute(
          "aria-label",
          format(t.cluster, {
            n: members.length,
            names:
              members.length > 3
                ? format(t.clusterMore, { names, more: members.length - 3 })
                : names,
          }),
        )
        const lead = members[0]!.marker.getLngLat()
        const marker = new Marker({ element: button, anchor: "center" }).setLngLat(lead)
        const cluster = { ids, el: button, marker }
        button.addEventListener("click", (e) => {
          e.stopPropagation()
          const inGroup = points.filter((p) => ids.includes(p.id))
          const spread = Math.max(
            ...inGroup.map((p) => Math.hypot(p.x - inGroup[0]!.x, p.y - inGroup[0]!.y)),
          )
          // The closest zoom that keeps every member on the map: the map's own limit, or where a city-level member's
          // place would drop under a quarter in view (each zoom level in shows a quarter of the area).
          const need = Math.max(
            0,
            ...members.map((x) => (x.shop.placeKm2 ?? 0) * CITY_LEVEL_SHARE * 1.1),
          )
          const room = need
            ? Math.log2(boxKm2(unobstructed(map, insets.current())) / need) / 2
            : Infinity
          const bounds = boundsOf(members.map((x) => x.shop))
          const fit =
            map.cameraForBounds(bounds, { padding: insets.current() })?.zoom ?? map.getMaxZoom()
          const target = Math.min(map.getMaxZoom(), map.getZoom() + room, fit)
          // Zoom in when that gets closer and parts them there (each level doubles screen distances); otherwise list.
          if (
            target - map.getZoom() >= 0.25 &&
            spread * 2 ** (target - map.getZoom()) >= CLUSTER_RADIUS
          )
            map.fitBounds(
              bounds,
              { padding: insets.current(), maxZoom: target, animate: !reduce },
              { originalEvent: e }, // the visitor's zoom: the results follow it
            )
          else {
            openList(cluster)
            // From the keyboard, focus goes into the list, as a marker's into its popover; Esc brings it back.
            if (e.detail === 0)
              popup?.getElement().querySelector<HTMLElement>("li > button")?.focus()
          }
        })
        marker.addTo(map)
        clusters.push(cluster)
      }
    }
    // A focused cluster that a regrouping replaces hands focus to what now stands for its lead shop.
    const relayout = () => {
      const focused = clusters.find((c) => c.el === document.activeElement)?.ids[0]
      layout()
      if (focused) shown(focused)?.focus()
    }
    layout()
    // Rebuilt under the visitor (the results followed the map): the shop selected before stays selected while it is
    // still on the map, and focus goes back to what stands for the same shop, into its popover, or else to the map.
    const kept = carry.current
    carry.current = { selected: null }
    // The selection to show: the link's `select=` on a first build and after Back and Forward, read here from the link
    // itself, so the server never handles it and every id makes the same page (K-11); only a shop on the map is
    // selected. Otherwise the one the visitor had, carried across the results following the map.
    const fromLink = !built.current || traversed.current
    built.current = true
    traversed.current = false
    const linked = new URL(window.location.href).searchParams.get("select")
    const reselect = fromLink ? linked : (kept.selected ?? linked)
    if (reselect && shown(reselect)) select(reselect, reselect === kept.selected ? "kept" : "link")
    const relisted = kept.listed
      ? clusters.find(
          (c) =>
            c.ids.length === kept.listed!.length && kept.listed!.every((id) => c.ids.includes(id)),
        )
      : undefined
    if (relisted) openList(relisted, false)
    if (kept.focus) {
      const reopened = popup as Popup | null // select() may have opened it
      const target =
        kept.focus === "popover"
          ? reopened?.getElement().querySelector<HTMLElement>("a, li > button")
          : shown(kept.focus)
      ;(target ?? map.getCanvas()).focus({ preventScroll: true })
    }

    // Esc closes the popover and returns focus to what stands for its shop (COMPONENT-STATES §3).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !popup) return
      // Back to what stands for the selected shop, or to the cluster whose list this was.
      const back = (selected ? shown(selected) : undefined) ?? anchor
      select(null, "map")
      back?.focus()
    }
    root.addEventListener("keydown", onKey)

    // Pointing at or focusing a card rings its marker, or the cluster holding it.
    const ring = (e: Event, on: boolean) => {
      const id = (e.target as Element | null)?.closest?.<HTMLElement>(CARD)?.dataset.shopCard
      const el = id ? shown(id) : undefined
      el?.classList.toggle("is-hover", on)
      // Keyboard on a card (COMPONENT-STATES §3a "Sync"): its marker comes into view only when it is off-screen, under
      // the controls or under the phone's sheet. A quiet move: the results stay.
      if (!on || e.type !== "focusin" || !el) return
      const { lng, lat } = markers.get(id!)!.shop
      const at = map.project([lng, lat])
      const pad = insets.current()
      if (
        at.x < pad.left ||
        at.x > root.clientWidth - pad.right ||
        at.y < pad.top ||
        at.y > root.clientHeight - pad.bottom
      )
        // Centred in the unobstructed map (above the phone's sheet); not when the list covers the map (List).
        if (!root.closest('[data-snap="full"]'))
          map.easeTo({
            center: [lng, lat],
            // The middle of the unobstructed map, as an offset from the container's (a padding would stay on the map).
            offset: [(pad.left - pad.right) / 2, (pad.top - pad.bottom) / 2],
            duration: reduce ? 0 : 300,
          })
    }
    const over = (e: Event) => ring(e, true)
    const out = (e: Event) => ring(e, false)
    for (const type of ["mouseover", "focusin"]) document.addEventListener(type, over)
    for (const type of ["mouseout", "focusout"]) document.addEventListener(type, out)

    // Ticket 103: a panel lying over the map (the landscape panel, the landing's In this view) hides what is under it,
    // so the markers and clusters there step aside: neither a pointer nor the keyboard reaches a button no one can see
    // (WCAG 2.4.11, 2.5.8). They are outside the view the map counts too (the cover is in its padding).
    // Only under the landscape panel, which covers the map's whole height (the landing's In this view, from 1280px, is
    // shorter than the map). Never the selected marker or the one a popover points at (focus returns to them).
    const underPanel = () => {
      const left = root.getBoundingClientRect().left
      const edge = root.closest("[data-land]")
        ? left + (parseFloat(getComputedStyle(root).getPropertyValue(COVER_LEFT)) || 0)
        : left
      for (const el of root.querySelectorAll<HTMLElement>(".map-marker, .map-cluster"))
        el.toggleAttribute(
          "data-under-panel",
          edge > left &&
            el !== anchor &&
            el.getAttribute("aria-pressed") !== "true" &&
            el.getBoundingClientRect().left < edge,
        )
    }
    const panelChange = new MutationObserver(underPanel)
    const shellEl = root.closest(".results-shell")
    if (shellEl)
      panelChange.observe(shellEl, {
        attributes: true,
        attributeFilter: ["data-view", "data-land"],
      })

    const onMapClick = () => select(null, "map")
    const onZoomEnd = () => {
      relayout()
      underPanel()
      cover()
    }
    map.on("click", onMapClick)
    map.on("zoomend", onZoomEnd)
    // A resize moves the map before it lays the clusters out again: look again after that.
    const onResize = () => {
      relayout()
      underPanel()
    }
    map.on("resize", onResize)
    map.on("moveend", cover)
    map.on("move", underPanel)
    underPanel()

    return () => {
      const active = document.activeElement
      carry.current = {
        selected,
        listed,
        focus: popup?.getElement().contains(active)
          ? "popover"
          : ([...markers.values()].find((x) => x.el === active)?.shop.id ??
            clusters.find((c) => c.el === active)?.ids[0]),
      }
      cancelAnimationFrame(frame)
      closePopup()
      for (const c of clusters.splice(0)) c.marker.remove()
      for (const { marker } of markers.values()) marker.remove()
      map.off("click", onMapClick)
      map.off("zoomend", onZoomEnd)
      map.off("resize", onResize)
      map.off("moveend", cover)
      map.off("move", underPanel)
      panelChange.disconnect()
      for (const type of ["mouseover", "focusin"]) document.removeEventListener(type, over)
      for (const type of ["mouseout", "focusout"]) document.removeEventListener(type, out)
      root.removeEventListener("keydown", onKey)
      for (const card of document.querySelectorAll(CARD)) card.removeAttribute("aria-current")
    }
  }, [shops, loaded])

  // The link's view changed without the visitor moving the map (Back, Forward, a Zoom out link): show it. Never during
  // the visitor's own move, which is newer and reports itself when it settles; a move the map makes itself gives way.
  useEffect(() => {
    const map = live.current
    if (!map || !loaded || !view || gesture.current || view === framed.current) return
    framed.current = view
    const now = unobstructed(map, insets.current())
    if (now.every((v, i) => Math.abs(v - view[i]!) < 0.002)) return
    map.fitBounds(view, { padding: insets.current(), animate: false })
  }, [view, loaded])

  /** Asks the browser once, on a press; a refusal or no position hands over to the search box (ticket 27). */
  const locate = () => {
    const unavailable = () => {
      setLocating(false)
      toast.info(t.locateUnavailable)
      document.querySelector<HTMLInputElement>('form[role="search"] [role="combobox"]')?.focus()
    }
    if (!("geolocation" in navigator)) return unavailable()
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        const round = (v: number) => Math.round(v * 100) / 100
        const [x, y] = [round(coords.longitude), round(coords.latitude)]
        // About 7 km a side around the rounded point, every edge in 2 decimals too.
        located.current?.(
          mapView([round(x - 0.05), round(y - 0.03), round(x + 0.05), round(y + 0.03)]),
        )
      },
      unavailable,
      { enableHighAccuracy: false, maximumAge: 600_000, timeout: 10_000 },
    )
  }

  // MapLibre makes this element `position: relative`, so it takes its size from the slot, not from inset.
  return (
    <>
      <div ref={container} className="size-full" />
      <p ref={announcer} aria-live="polite" className="sr-only" />
      {locateEl
        ? createPortal(
            <button
              type="button"
              data-locate
              aria-label={t.locate}
              title={t.locateHint}
              aria-busy={locating || undefined}
              aria-disabled={locating || undefined}
              // Not `disabled`: the button keeps keyboard focus while the browser answers.
              onClick={() => (locating ? undefined : locate())}
            >
              {locating ? (
                <span className="spinner mx-auto" aria-hidden="true" />
              ) : (
                <LocateFixedIcon aria-hidden="true" className="mx-auto size-5" />
              )}
            </button>,
            locateEl,
          )
        : null}
    </>
  )
}
