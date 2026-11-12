// The phone shell's contract between the results sheet (components/discovery/results-shell.tsx) and the live map
// (components/discovery/atlas-map.tsx) and its slot (explore-map.tsx), ticket 28.

/** Phones: the map-first shell with the results sheet (the md breakpoint, COMPONENT-STATES §3a). */
export const PHONE = "(max-width: 767px)"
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
