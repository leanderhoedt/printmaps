// Place resolution (ticket 05, FR-054.2, docs/GAZETTEER.md; geo-expansion tickets 02 and 03). The database reads an
// input (lookup_places, migrations 0050 and 0051: by slug, name, alias, official name, postal code or the start of a
// name, by index); these pure functions turn its answer into a place or suggestions, so search parsing (S1), the API,
// suggestions, nominations and imports apply one rule. No imports: `pnpm content:sync` loads this file with Node's
// type stripping.

/** A place as a lookup names it: with its region and its country's name, which tell same-named places apart. */
export type Place = {
  id: string
  slug: string
  country: string
  name_en: string
  region: string | null
  country_name: string
}

/** What the gazetteer holds for one input: each list most populous first, then by slug (lookup_places). */
export type PlaceAnswer = {
  /** The input is this place's slug. */
  readonly slug: boolean
  /** Places one of whose names equals the input once normalised, or that list it as a postal code. */
  readonly exact: readonly string[]
  /** Places a name of which starts with the input, when none matched exactly (and it is no postal code). */
  readonly prefix: readonly string[]
  /** `exact` holds the places of a postal code, at most 20 per country (each country reads it by its own rule). */
  readonly postal: boolean
}

/**
 * The gazetteer as resolution reads it: the whole answer for an input, its exact part only (no start-of-name search:
 * a search's phrases, an import's cells), the places the answers named, and the search's country (ADR-0012 §6).
 * `view`: a parser tells the lookup the map view it read; the country whose coverage polygon holds its centre (none
 * when several or none do) is then `country`, where a bare postal code resolves first.
 */
export type Places = {
  answer: (input: string) => PlaceAnswer
  /** `country`: read a postal code with that country's places first (else the search's country's). */
  exact: (input: string, country?: string) => Pick<PlaceAnswer, "slug" | "exact" | "postal">
  /** The input read among one country's places only (geo-expansion ticket 08), the start of names there too. */
  inCountry: (input: string, country: string) => PlaceAnswer
  place: (slug: string) => Place | undefined
  country?: string
  view?: (box: readonly [number, number, number, number]) => void
}

/** Most places one kind of an answer holds (lookup_places). */
export const ANSWER_CAP = 20

export const NO_ANSWER: PlaceAnswer = Object.freeze({
  slug: false,
  exact: Object.freeze([]),
  prefix: Object.freeze([]),
  postal: false,
})
/** No place at all: what a search reads when a link already names its place. */
export const NO_PLACES: Places = {
  answer: () => NO_ANSWER,
  exact: () => NO_ANSWER,
  inCountry: () => NO_ANSWER,
  place: () => undefined,
}

/** A place page's address (ticket 40): `/places/be/ghent`. */
export const placePath = (country: string, slug: string) =>
  `/places/${country.toLowerCase()}/${slug}`

/** Where a place is: "Texas, United States" (its region, if it has one, and its country). */
export const placeWhere = (place: Pick<Place, "region" | "country_name">) =>
  [place.region, place.country_name].filter(Boolean).join(", ")

/** A place as suggestions name it (ADR-0012 §6): "Paris, Texas, United States". Resolution reads it back. */
export const placeLabel = (place: Place) => `${place.name_en}, ${placeWhere(place)}`

/** A place page's name: its label when another place has its name (`shared`), so the two pages' titles differ. */
export const placeTitle = (place: Place, shared: boolean) =>
  shared ? placeLabel(place) : place.name_en

/**
 * A profile's address line as its country writes it (`countries.address_format`, ADR-0012 §6): "Ghent, 9000 ·
 * Belgium", "Portland, Oregon 97201 · United States". A region or postal code the listing has not goes with the space
 * before it, or else the separator after it ("Ghent, Belgium"). No street address is stored.
 */
export function addressLine(
  format: string,
  parts: { place: string; region: string | null; postal: string | null; country: string },
) {
  let line = format
  for (const key of ["region", "postal"] as const)
    if (!parts[key])
      line = line.replace(new RegExp(`(?<![,·]) \\{${key}\\}|\\{${key}\\}(, | · | )`), "")
  return line.replace(
    /\{(place|region|postal|country)\}/g,
    (_, key: keyof typeof parts) => parts[key] ?? "",
  )
}

/** A slug's label, or the slug itself for a place the answers did not name (so a list of labels keeps its length). */
export const labelOf = (slug: string, places: Pick<Places, "place">) => {
  const place = places.place(slug)
  return place ? placeLabel(place) : slug
}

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
 * The places an input names exactly (the database reads a label, "Paris, Texas", as the places of that name there). A
 * postal code's places in the search's `country` come first: if it has any, only those (`1000` on a view of Belgium is
 * Brussels, not Sofia). A name keeps all of its places: population orders them, it never picks one.
 */
function named(
  input: string,
  places: Places,
  country: string | null | undefined,
): readonly string[] {
  const answer = places.exact(input)
  if (!answer.postal || !country) return answer.exact
  const inCountry = (slugs: readonly string[]) =>
    slugs.filter((s) => places.place(s)?.country === country)
  const local = inCountry(answer.exact)
  // The lookup put the search's own country (`places.country`) first, so a full answer leaves out only another
  // country's places (a place read beside the code): read the code again with that country first.
  if (local.length || answer.exact.length < ANSWER_CAP || country === places.country)
    return local.length ? local : answer.exact
  const own = inCountry(places.exact(input, country).exact)
  return own.length ? own : answer.exact
}

/**
 * Resolves user input to one place, or to suggestions. A name, alias or postal code (`9000`, NL `3011 AB`) that fits
 * exactly one place matches it. Input that fits several places, or only the start of names, returns suggestions and
 * never a match. `country`: the search's (ADR-0012 §6), for a postal code; null for none.
 */
export function resolvePlace(
  input: string,
  places: Places,
  country: string | null | undefined = places.country,
): { place?: string; suggestions: string[] } {
  const fits = named(input, places, country)
  if (fits.length === 1) return { place: fits[0], suggestions: [] }
  return { suggestions: [...(fits.length ? fits : places.answer(input).prefix)] }
}

/**
 * An input read in a country the user named (a nomination's choice, an import row's `country`; geo-expansion ticket 08):
 * the one place there it names (slug, name or postal code), else the places there it names, else those there whose name
 * it starts.
 */
export function findPlaceIn(
  input: string,
  places: Places,
  country: string,
): { place?: string; suggestions: string[] } {
  const found = places.inCountry(input, country)
  if (found.slug) return { place: input, suggestions: [] }
  if (found.exact.length === 1) return { place: found.exact[0], suggestions: [] }
  return { suggestions: [...(found.exact.length ? found.exact : found.prefix)] }
}

/** A place by its slug, or as resolvePlace reads a name in any language or a postal code. */
export function findPlace(
  input: string,
  places: Places,
  country: string | null | undefined = places.country,
): { place?: string; suggestions: string[] } {
  return places.answer(input).slug
    ? { place: input, suggestions: [] }
    : resolvePlace(input, places, country)
}

/**
 * The places a slug, name, alias or postal code names exactly, as findPlace reads it (one: that place; several: an
 * ambiguous name), for reading every phrase of a search (ticket 19). It asks for no start-of-name search.
 */
export function exactPlaces(
  input: string,
  places: Places,
  country: string | null | undefined = places.country,
): readonly string[] {
  return places.exact(input).slug ? [input] : named(input, places, country)
}

/** Text as a slug's words, ASCII only: `Sint-Niklaas` → `sint-niklaas`; nothing for text with no ASCII letter or digit. */
export const slugify = (...parts: (string | null)[]) =>
  parts
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

/**
 * A new place's slug (ADR-0012 §5): its English name (`paris`), else with its region and country when that is taken
 * (`paris-texas-us`), else with its source's id (`paris-4717560`); when that is taken too, it throws (the loader reports
 * the place). `name` is the name in ASCII (GeoNames' ASCII name; ticket 07 owns names in other scripts). Slugs are
 * global and never change: a reload matches a place by its source id and keeps the slug it has.
 */
export function newPlaceSlug(
  place: { name: string; region: string | null; country: string; sourceRef: string },
  taken: (slug: string) => boolean,
): string {
  const name = slugify(place.name) || "place"
  const slug = [
    name,
    `${name}-${slugify(place.region, place.country)}`,
    `${name}-${slugify(place.sourceRef)}`,
  ].find((s) => !taken(s))
  if (!slug)
    throw new Error(`No free slug for ${place.name} (${place.country}, ${place.sourceRef}).`)
  return slug
}
