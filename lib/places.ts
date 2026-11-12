// Place resolution against the gazetteer (ticket 05, FR-054.2, docs/GAZETTEER.md). Pure functions over `places` rows,
// so search parsing (S1) and `pnpm content:sync` (the taxonomy collision check) match names the same way. No imports:
// the sync script loads this file with Node's type stripping.

export type PlaceNames = {
  slug: string
  name_en: string
  name_nl: string | null
  name_fr: string | null
  name_de: string | null
  aliases: string[]
  postal_codes: string[]
}

/** A place page's address (ticket 40): `/places/be/ghent`. */
export const placePath = (country: string, slug: string) =>
  `/places/${country.toLowerCase()}/${slug}`

/** Lower case, no accents, punctuation as single spaces: `Liège` → `liege`, `Sint-Niklaas` → `sint niklaas`. */
export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

/** Every name a place is searched by: English, official, aliases. Normalised. */
export const placeNames = (place: PlaceNames) =>
  [place.name_en, place.name_nl, place.name_fr, place.name_de, ...place.aliases]
    .filter((name): name is string => !!name)
    .map(normalize)

/**
 * Resolves user input to one place, or to suggestions. A name, alias or postal code (`9000`, NL `3011 AB`) that fits
 * exactly one place matches it. Input that fits several places, or only the start of names, returns suggestions and
 * never a match.
 */
export function resolvePlace(
  input: string,
  places: PlaceNames[],
): { place?: string; suggestions: string[] } {
  const query = normalize(input)
  if (!query) return { suggestions: [] }
  const postal = /^(\d{4})(?: ?[a-z]{2})?$/.exec(query)?.[1]
  const slugs = (fits: (place: PlaceNames) => boolean) =>
    places
      .filter(fits)
      .map((p) => p.slug)
      .sort()
  const exact = slugs((p) =>
    postal ? p.postal_codes.includes(postal) : placeNames(p).includes(query),
  )
  if (exact.length === 1) return { place: exact[0], suggestions: [] }
  if (exact.length > 1) return { suggestions: exact }
  if (postal || query.length < 2) return { suggestions: [] }
  // ponytail: a linear scan; fine for a few thousand municipalities, index the names if search needs it faster.
  return { suggestions: slugs((p) => placeNames(p).some((name) => name.startsWith(query))) }
}

/** A place by its slug, or as resolvePlace reads a name in any language or a postal code. */
export function findPlace(
  input: string,
  places: PlaceNames[],
): { place?: string; suggestions: string[] } {
  return places.some((p) => p.slug === input)
    ? { place: input, suggestions: [] }
    : resolvePlace(input, places)
}

const exactIndexes = new WeakMap<PlaceNames[], Map<string, string[]>>()

/**
 * The places a slug, name, alias or postal code names exactly, as findPlace reads it (one: that place; several: an
 * ambiguous name), from an index built once per gazetteer list, for reading every phrase of a search (ticket 19).
 */
export function exactPlaces(input: string, places: PlaceNames[]): string[] {
  let index = exactIndexes.get(places)
  if (!index) {
    const built = new Map<string, string[]>()
    const add = (key: string, slug: string) => {
      const list = built.get(key) ?? []
      if (!list.includes(slug)) built.set(key, [...list, slug].sort())
    }
    for (const p of places) {
      add(`=${p.slug}`, p.slug)
      for (const name of placeNames(p)) add(name, p.slug)
      for (const code of p.postal_codes) add(`#${code}`, p.slug)
    }
    exactIndexes.set(places, (index = built))
  }
  if (index.has(`=${input}`)) return [input]
  const query = normalize(input)
  const postal = /^(\d{4})(?: ?[a-z]{2})?$/.exec(query)?.[1]
  return (query && index.get(postal ? `#${postal}` : query)) || []
}
