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
} from "maplibre-gl"
import { useEffect, useRef } from "react"

import {
  atlasStyle,
  MAP_BOUNDS,
  MAP_LABELS,
  MAP_TOKEN_VARS,
  MAP_VIEW,
  type MapTokens,
} from "@/lib/map/atlas-style"
import { fan, groupMarkers } from "@/lib/map/clusters"
import type { MapShop } from "@/lib/map/shops"
import { messages } from "@/lib/messages"

// The live map (ticket 11, COMPONENT-STATES §3, the approved validation design's atlas-map.js). Loaded only on demand by
// ExploreMap. Markers are real buttons, one per result with a public position (decided on the server, ADR-0005).
// Selecting a marker opens its popover and marks its list card `aria-current`; pointing at or focusing a card rings its
// marker. Every map action has a list equivalent: the card links to the same profile and website.

const m = messages.explore
const t = m.map

// MapLibre finds its worker next to its own module, which a bundle moves; the build emits the file at this URL instead.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href)

const fill = (template: string, values: Record<string, string>) =>
  Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), template)
const number = (shop: MapShop) => String(shop.position).padStart(2, "0")
// The name starts with the number the marker shows (WCAG 2.5.3); `aria-pressed` says whether it is selected.
const markerName = (shop: MapShop) =>
  fill(t.marker, { n: number(shop), shop: shop.name, place: shop.place })

function readTokens(): MapTokens {
  const style = getComputedStyle(document.documentElement)
  return Object.fromEntries(
    Object.entries(MAP_TOKEN_VARS).map(([key, name]) => [key, style.getPropertyValue(name).trim()]),
  ) as MapTokens
}

/** The popover (COMPONENT-STATES §3): name, place, the city-level line, View profile and the website. Text only. */
function popoverContent(shop: MapShop) {
  const box = document.createElement("div")
  box.className = "grid gap-2"
  const name = document.createElement("p")
  name.className = "font-display text-(length:--fs-title-sm) leading-tight font-bold"
  name.textContent = shop.name
  const place = document.createElement("p")
  place.className = "text-(length:--fs-small) text-muted-foreground"
  place.textContent = shop.place
  box.append(name, place)
  if (shop.approximate) {
    const line = document.createElement("p")
    line.className = "t-caption italic"
    line.textContent = m.cityLevel
    box.append(line)
  }
  const actions = document.createElement("p")
  actions.className = "mt-1 flex flex-wrap gap-x-4 gap-y-2 text-(length:--fs-small) font-medium"
  const profile = document.createElement("a")
  profile.href = `/shops/${shop.slug}`
  profile.className = "text-link underline underline-offset-3"
  profile.textContent = m.viewProfile
  profile.setAttribute(
    "aria-label",
    `${m.viewProfile} ${fill(m.viewProfileSr, { shop: shop.name })}`,
  )
  actions.append(profile)
  if (shop.website) {
    const site = document.createElement("a")
    site.href = shop.website
    site.target = "_blank"
    site.rel = "noopener noreferrer"
    site.className = "text-link underline underline-offset-3"
    site.textContent = m.website
    site.setAttribute("aria-label", `${m.website} ${fill(m.websiteSr, { shop: shop.name })}`)
    actions.append(site)
  }
  box.append(actions)
  return box
}

export function AtlasMap({
  shops,
  onState,
}: {
  shops: MapShop[]
  onState: (state: "ready" | "failed") => void
}) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = container.current
    if (!root) return
    let map: MapLibreMap
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const bounds = shops.length
      ? shops.reduce(
          (b, s) => b.extend([s.lng, s.lat]),
          new LngLatBounds([shops[0]!.lng, shops[0]!.lat], [shops[0]!.lng, shops[0]!.lat]),
        )
      : new LngLatBounds(MAP_VIEW)
    // Keep markers clear of the control corners: zoom top right on a wide map, bottom right (above the credit) on a
    // narrow one.
    const narrow = root.clientWidth < 480
    const padding = narrow
      ? { top: 40, right: 64, bottom: 136, left: 40 }
      : { top: 104, right: 72, bottom: 48, left: 48 }
    try {
      map = new MapLibreMap({
        container: root,
        style: atlasStyle(readTokens()),
        bounds,
        fitBoundsOptions: { padding, maxZoom: 12 }, // the Natural Earth base map has no streets to show closer in
        maxBounds: MAP_BOUNDS,
        minZoom: 5,
        maxZoom: 14,
        attributionControl: false,
        cooperativeGestures: true, // the page scrolls past the map: Ctrl/⌘ + wheel or two fingers move it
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
    map.touchZoomRotate.disableRotation()
    // On a narrow map the zoom buttons sit low on the right, clear of a popover that opens above its marker.
    map.addControl(
      new NavigationControl({ showCompass: false }),
      narrow ? "bottom-right" : "top-right",
    )
    // The credit stays readable (COMPONENT-STATES §3): bottom right beside the scale on a wide map; on a narrow one it
    // goes bottom left under the scale, so it never crosses the map above the zoom buttons.
    map.addControl(
      new AttributionControl({ compact: false, customAttribution: t.attribution }),
      narrow ? "bottom-left" : "bottom-right",
    )
    map.addControl(new ScaleControl({ maxWidth: 96, unit: "metric" }), "bottom-left")
    let ready = false
    map.on("error", () => {
      if (!ready) onState("failed")
    })
    map.once("load", () => {
      ready = true
      root.dataset.markers = String(shops.length)
      onState("ready")
    })

    // Place and country names: HTML labels, so no glyph server.
    const labels: Marker[] = []
    const label = (
      text: string,
      at: [number, number],
      anchor: "left" | "right" | "top" | "center",
    ) => {
      const el = document.createElement("span")
      el.className = "map-label"
      el.setAttribute("aria-hidden", "true")
      el.textContent = text
      labels.push(new Marker({ element: el, anchor }).setLngLat(at).addTo(map))
    }
    for (const l of MAP_LABELS) label(l.text, l.at, "center")
    void fetch("/map/places.geojson")
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          places: {
            features: {
              properties: { name: string; side?: string }
              geometry: { coordinates: [number, number] }
            }[]
          } | null,
        ) => {
          for (const f of places?.features ?? [])
            label(
              f.properties.name,
              f.geometry.coordinates,
              f.properties.side === "left"
                ? "right"
                : f.properties.side === "below"
                  ? "top"
                  : "left",
            )
        },
      )
      .catch(() => {})

    // Markers and selection.
    const markers = new Map<string, { el: HTMLButtonElement; marker: Marker; shop: MapShop }>()
    let popup: Popup | null = null
    // While a popover is open, the buttons it covers step aside, so nothing hides under it (WCAG 2.5.8).
    const covered: HTMLElement[] = []
    const uncover = () => {
      for (const el of covered.splice(0)) el.style.visibility = ""
    }
    const cover = () => {
      uncover()
      if (!popup) return
      const box = popup.getElement().getBoundingClientRect()
      for (const el of root.querySelectorAll<HTMLElement>(".map-marker, .map-cluster")) {
        if (el.getAttribute("aria-pressed") === "true") continue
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
    const cards = () => document.querySelectorAll<HTMLElement>("[data-shop-card]")
    const select = (id: string | null, from: "marker" | "map") => {
      for (const [key, { el }] of markers) {
        el.setAttribute("aria-pressed", String(key === id))
      }
      for (const card of cards())
        if (card.dataset.shopCard === id) card.setAttribute("aria-current", "true")
        else card.removeAttribute("aria-current")
      if (popup) {
        const closing = popup
        popup = null
        closing.remove()
      }
      const chosen = id ? markers.get(id) : undefined
      if (!chosen) return
      // Side by side (lg), bring its card into view; stacked, the card is below the map and the popover has the same
      // actions, so the page stays where the visitor is looking.
      if (from === "marker" && window.matchMedia("(min-width: 1024px)").matches)
        document
          .querySelector(`[data-shop-card="${CSS.escape(chosen.shop.id)}"]`)
          ?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" })
      // The popover points at the button, which a fan-out may have moved off its point.
      const { x: ox, y: oy } = chosen.marker.getOffset()
      const above: [number, number] = [ox, oy - 22]
      const below: [number, number] = [ox, oy + 8]
      // A narrow map first brings the marker to the middle, a little low, so the popover above it always fits.
      if (narrow)
        map.easeTo({
          duration: 0,
          center: chosen.marker.getLngLat(),
          offset: [-ox, root.clientHeight * 0.22 - oy],
        })
      popup = new Popup({
        closeButton: true,
        closeOnClick: false,
        focusAfterOpen: false,
        maxWidth: `${Math.min(300, root.clientWidth - 32)}px`, // never wider than a phone's map, so it can fit
        anchor: narrow ? "bottom" : undefined,
        offset: {
          center: [ox, oy],
          top: below,
          "top-left": below,
          "top-right": below,
          bottom: above,
          "bottom-left": above,
          "bottom-right": above,
          left: [ox + 20, oy - 11],
          right: [ox - 20, oy - 11],
        },
      })
        .setLngLat(chosen.marker.getLngLat())
        .setDOMContent(popoverContent(chosen.shop))
        .addTo(map)
      const own = popup
      own.on("close", () => {
        uncover()
        if (popup === own) select(null, "map")
      })
      requestAnimationFrame(cover)
    }
    // Added last to first, so where markers overlap the higher-ranked one is on top (clusters are ticket 18).
    for (const shop of [...shops].reverse()) {
      const el = document.createElement("button")
      el.type = "button"
      el.className = shop.approximate
        ? "marker map-marker map-marker-touch marker-approx"
        : "marker map-marker map-marker-touch"
      el.textContent = number(shop)
      el.dataset.shopId = shop.id
      el.dataset.lng = String(shop.lng)
      el.dataset.lat = String(shop.lat)
      el.addEventListener("click", (e) => {
        e.stopPropagation()
        select(shop.id, "marker")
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
    map.on("click", () => select(null, "map"))

    // Clusters: markers that would overlap merge into a count (owner 2026-11-07; COMPONENT-STATES §3). A cluster zooms in
    // to its shops; where zooming cannot part them (one shared point, such as a town's city-level shops), it fans them
    // out around the point. Regrouped after every zoom and resize, so it is screen geometry only.
    const touch = window.matchMedia("(pointer: coarse)").matches
    const radius = touch ? 52 : 44 // a cluster's size (40px, 44px on touch) plus a little air, so none touch
    const clusters: Marker[] = []
    let fanned: string[] | null = null
    const offsetOf = (shop: MapShop): [number, number] => (shop.approximate ? [0, 0] : [0, -6])
    const layout = () => {
      for (const c of clusters.splice(0)) c.remove()
      const ordered = shops.map((shop) => {
        const point = map.project([shop.lng, shop.lat])
        return { id: shop.id, x: point.x, y: point.y }
      })
      const at = new Map(ordered.map((o) => [o.id, o]))
      const groups = groupMarkers(ordered, radius)
      // A fanned-out group takes the space around it: anything else within its ring plus one radius steps aside until
      // the next zoom or click, so no two buttons ever overlap (WCAG 2.5.8).
      const open = fanned
        ? groups.find((ids) => ids.every((id) => fanned!.includes(id)))
        : undefined
      const lead = open ? at.get(open[0]!)! : undefined
      const reach = open ? Math.hypot(...fan(open.length, radius)[0]!) + radius : 0
      for (const ids of groups) {
        const members = ids.map((id) => markers.get(id)!)
        if (
          lead &&
          ids !== open &&
          ids.some((id) => Math.hypot(at.get(id)!.x - lead.x, at.get(id)!.y - lead.y) < reach)
        ) {
          for (const { el } of members) el.style.display = "none"
          continue
        }
        if (members.length === 1 || ids === open) {
          const offsets =
            members.length === 1 ? [[0, 0] as [number, number]] : fan(members.length, radius)
          members.forEach(({ el, marker, shop }, i) => {
            const [dx, dy] = offsetOf(shop)
            marker.setOffset([dx + offsets[i]![0], dy + offsets[i]![1]])
            el.style.display = ""
          })
          continue
        }
        for (const { el } of members) el.style.display = "none"
        const button = document.createElement("button")
        button.type = "button"
        button.className = "map-cluster"
        button.textContent = String(members.length)
        button.dataset.members = ids.join(" ")
        const names = members
          .slice(0, 3)
          .map((x) => x.shop.name)
          .join(", ")
        button.setAttribute(
          "aria-label",
          fill(t.cluster, {
            n: String(members.length),
            names:
              members.length > 3
                ? fill(t.clusterMore, { names, more: String(members.length - 3) })
                : names,
          }),
        )
        button.addEventListener("click", (e) => {
          e.stopPropagation()
          const points = ordered.filter((o) => ids.includes(o.id))
          const spread = Math.max(
            ...points.map((o) => Math.hypot(o.x - points[0]!.x, o.y - points[0]!.y)),
          )
          // Zooming in multiplies screen distances by 2 per level: if even the closest zoom cannot part them, fan out.
          if (spread * 2 ** (map.getMaxZoom() - map.getZoom()) >= radius) {
            const box = members.reduce(
              (b, { shop }) => b.extend([shop.lng, shop.lat]),
              new LngLatBounds(
                [members[0]!.shop.lng, members[0]!.shop.lat],
                [members[0]!.shop.lng, members[0]!.shop.lat],
              ),
            )
            map.fitBounds(box, { padding, maxZoom: map.getMaxZoom(), animate: !reduce })
          } else {
            fanned = ids
            layout()
            members[0]!.el.focus()
          }
        })
        clusters.push(
          new Marker({ element: button, anchor: "center" })
            .setLngLat(members[0]!.marker.getLngLat())
            .addTo(map),
        )
      }
    }
    map.on("zoomstart", () => {
      fanned = null
    })
    map.on("zoomend", () => {
      layout()
      cover()
    })
    map.on("moveend", cover)
    map.on("resize", layout)
    map.once("load", layout)

    // Esc closes the popover and returns focus to its marker (COMPONENT-STATES §3).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !popup) return
      const current = [...markers.values()].find(
        (x) => x.el.getAttribute("aria-pressed") === "true",
      )
      select(null, "map")
      current?.el.focus()
    }
    root.addEventListener("keydown", onKey)

    // Pointing at or focusing a card rings its marker.
    const ring = (e: Event, on: boolean) => {
      const card = (e.target as Element | null)?.closest?.<HTMLElement>("[data-shop-card]")
      const hit = card?.dataset.shopCard ? markers.get(card.dataset.shopCard) : undefined
      hit?.el.classList.toggle("is-hover", on)
    }
    const over = (e: Event) => ring(e, true)
    const out = (e: Event) => ring(e, false)
    document.addEventListener("mouseover", over)
    document.addEventListener("mouseout", out)
    document.addEventListener("focusin", over)
    document.addEventListener("focusout", out)

    // Dark mode follows the system: repaint with the other token set.
    const scheme = window.matchMedia("(prefers-color-scheme: dark)")
    const repaint = () => map.setStyle(atlasStyle(readTokens()))
    scheme.addEventListener("change", repaint)

    return () => {
      scheme.removeEventListener("change", repaint)
      document.removeEventListener("mouseover", over)
      document.removeEventListener("mouseout", out)
      document.removeEventListener("focusin", over)
      document.removeEventListener("focusout", out)
      root.removeEventListener("keydown", onKey)
      for (const card of cards()) card.removeAttribute("aria-current")
      map.remove()
    }
  }, [shops, onState])

  // MapLibre makes this element `position: relative`, so it takes its size from the slot, not from inset.
  return <div ref={container} className="size-full" />
}
