// Place resolution (ticket 05, FR-054.2, docs/GAZETTEER.md; geo-expansion ticket 02). The database reads an input
// (lookup_places, migration 0050: by slug, name, alias, postal code or the start of a name, by index); these pure
// functions turn its answer into a place or suggestions, so search parsing (S1), the API, suggestions, nominations and
// imports apply one rule. No imports: `pnpm content:sync` loads this file with Node's type stripping.

/** A place as a lookup names it. */
export type Place = { id: string; slug: string; country: string; name_en: string }

/** What the gazetteer holds for one input: each list by slug, at most 20 (lookup_places). */
export type PlaceAnswer = {
  /** The input is this place's slug. */
  readonly slug: boolean
  /** Places one of whose names or aliases equals the input once normalised, or that list it as a postal code. */
  readonly exact: readonly string[]
  /** Places a name of which starts with the input, when none matched exactly (and it is no postal code). */
  readonly prefix: readonly string[]
}

/**
 * The gazetteer as resolution reads it: the whole answer for an input, its exact part only (no start-of-name search:
 * a search's phrases, an import's cells), and the places the answers named.
 */
export type Places = {
  answer: (input: string) => PlaceAnswer
  exact: (input: string) => Pick<PlaceAnswer, "slug" | "exact">
  place: (slug: string) => Place | undefined
}

export const NO_ANSWER: PlaceAnswer = Object.freeze({
  slug: false,
  exact: Object.freeze([]),
  prefix: Object.freeze([]),
})
/** No place at all: what a search reads when a link already names its place. */
export const NO_PLACES: Places = {
  answer: () => NO_ANSWER,
  exact: () => NO_ANSWER,
  place: () => undefined,
}

/** A place page's address (ticket 40): `/places/be/ghent`. */
export const placePath = (country: string, slug: string) =>
  `/places/${country.toLowerCase()}/${slug}`

/**
 * Lower case, no accents, punctuation as single spaces: `Liège` → `liege`, `Sint-Niklaas` → `sint niklaas`. Letters
 * keep their script (`Łódź` → `łodz`). The database folds place names the same way (place_key, migration 0050;
 * tests/support/place-keys.ts holds both to one table).
 */
export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

/**
 * Resolves user input to one place, or to suggestions. A name, alias or postal code (`9000`, NL `3011 AB`) that fits
 * exactly one place matches it. Input that fits several places, or only the start of names, returns suggestions and
 * never a match.
 */
export function resolvePlace(
  input: string,
  places: Places,
): { place?: string; suggestions: string[] } {
  const { exact, prefix } = places.answer(input)
  if (exact.length === 1) return { place: exact[0], suggestions: [] }
  return { suggestions: [...(exact.length ? exact : prefix)] }
}

/** A place by its slug, or as resolvePlace reads a name in any language or a postal code. */
export function findPlace(
  input: string,
  places: Places,
): { place?: string; suggestions: string[] } {
  return places.answer(input).slug ? { place: input, suggestions: [] } : resolvePlace(input, places)
}

/**
 * The places a slug, name, alias or postal code names exactly, as findPlace reads it (one: that place; several: an
 * ambiguous name), for reading every phrase of a search (ticket 19). It asks for no start-of-name search.
 */
export function exactPlaces(input: string, places: Places): readonly string[] {
  const answer = places.exact(input)
  return answer.slug ? [input] : answer.exact
}
