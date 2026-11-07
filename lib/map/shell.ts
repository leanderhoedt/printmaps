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
