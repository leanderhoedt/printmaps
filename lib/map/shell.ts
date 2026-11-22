// The phone shell's contract between the results sheet (components/discovery/results-shell.tsx) and the live map
// (components/discovery/atlas-map.tsx) and its slot (explore-map.tsx), ticket 28.

import type { View } from "@/lib/discovery/query"

/**
 * Phones in portrait (below md, and not a short landscape screen): the map-first shell with the results sheet
 * (COMPONENT-STATES §3a). The CSS variant `sheet:` is the same query (app/globals.css).
 */
export const PHONE =
  "(max-width: 767px) and (orientation: portrait), (max-width: 767px) and (min-height: 501px)"
/**
 * Landscape phones (D-031, ticket 34): landscape and at most 500px tall, whatever the width: the side panel beside the
 * live map. The CSS variant `land:` is the same query.
 */
export const LANDSCAPE = "(orientation: landscape) and (max-height: 500px)"
/** Either map-first shell: there the map fills the screen and the results always follow it. */
export const MAP_FIRST = `${PHONE}, ${LANDSCAPE}`
/**
 * The Explore view on show in this visit (ticket 91): the shell keeps it, a client navigation's new shell and the search
 * read it. Page memory, not the session's storage: a page load (a fresh link, a reload, a new tab) starts without one,
 * as the server's layout does, so nothing switches after the first paint (R-103). Written only in effects and handlers,
 * never while rendering, so a server never holds one.
 */
let visitView: View | null = null
export const keptView = () => visitView
export const keepView = (view: View) => {
  visitView = view
}
/** The results list's id: the handle controls it. */
export const RESULTS_LIST = "results-list"
/** Sent by the map when a marker is tapped, with the shop's id: the sheet rises to its card. */
export const SELECT_EVENT = "atlas:select"
/** The sheet's height at half, in px, on the shell: the map frames above it and counts only that view. */
export const SHEET_HALF = "--sheet-half"
/** A panel over the map's left side, in px (the landing's "In this view", ticket 23): markers are framed beside it. */
export const COVER_LEFT = "--map-cover-left"

/**
 * Sets one parameter of the current link in place, or removes it (no new search, no history entry): the phone shell's
 * `view` and the map's `select`. The state is null so Next.js takes the new link as its own.
 */
export function replaceParam(name: string, value: string | null) {
  const url = new URL(window.location.href)
  if (value) url.searchParams.set(name, value)
  else url.searchParams.delete(name)
  if (url.href !== window.location.href) window.history.replaceState(null, "", url)
}

/** Scrolls the results list (not the page) so `card` sits at its top, with a little air. */
export function scrollListTo(list: Element, card: Element) {
  list.scrollTo({
    top: list.scrollTop + card.getBoundingClientRect().top - list.getBoundingClientRect().top - 8,
  })
}

/**
 * The landing's phone shell without JavaScript (ticket 35): no shell, as Explore's <noscript> style; the static plate
 * stays a framed picture, and the cards follow it.
 */
export const landingNoScript = `@media ${PHONE} {
  .results-shell { display: flex; flex-direction: column; height: auto; overflow: visible; margin-inline: 0; }
  .results-shell [data-shell-map] { order: -1; position: relative; inset: auto; height: 26rem; }
  .results-shell [data-sheet] { position: static; height: auto; border: 0; box-shadow: none; }
  .results-shell #${RESULTS_LIST} { overflow: visible; }
}`
