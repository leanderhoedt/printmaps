/*
 * Ticket 54: the names and sizes of an approved image's public derivatives (WebP, made at approval), shared by the store,
 * the profile and the route that serves them. Pure, so pages import it without the image library.
 */

/** The widths an approved image is served at: the profile's card at 1x and 2x, never wider than the original. */
export const derivativeWidths = (width: number) => [
  ...new Set([480, 960].map((w) => Math.min(w, width))),
]

/** A derivative's name: the original's key without its extension, then the width. */
export const derivativeKey = (key: string, width: number) =>
  `${key.slice(0, key.lastIndexOf("."))}-${width}.webp`

/** A derivative's name read back: the record's id part and the width, or null for any other name. */
export function readDerivative(name: string) {
  const match = /^([0-9a-f-]{36})-([1-9]\d{1,3})\.webp$/.exec(name)
  return match ? { id: match[1]!, width: Number(match[2]) } : null // no leading zero: one name per file
}

/** Where the public route serves a derivative. */
export const mediaUrl = (key: string, width: number) => `/media/${derivativeKey(key, width)}`
