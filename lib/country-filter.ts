import { z } from "zod"

/*
 * Geo-expansion ticket 08 (ADR-0012 §10): the country filter of the admin queues, URL state (`?country=NL`) applied on
 * the server. Pure. `countriesOf`: a record's countries (an import batch may have several, a record none); `counted`:
 * what an option's count counts (what waits). Only a code the atlas has a country for filters.
 */
/** A link's or a form's `country`: a two-letter code, anything else none. */
export const countryParam = z
  .string()
  .regex(/^[A-Z]{2}$/)
  .optional()
  .catch(undefined)

/** `href` (a link or a redirect, with or without a query) keeping the filter it came from. */
export function keepCountry(href: string, country: unknown) {
  const code = countryParam.parse(country)
  return code ? `${href}${href.includes("?") ? "&" : "?"}country=${code}` : href
}

export type CountryOption = { code: string; name: string; count: number }
export type CountryView<T> = {
  selected: string | null
  shown: T[]
  /** Every counted record, whatever the filter. */
  total: number
  /** The countries these records are in, and the chosen one, by name. */
  options: CountryOption[]
}

export function byCountry<T>(
  items: readonly T[],
  countriesOf: (item: T) => readonly string[],
  names: ReadonlyMap<string, string>,
  requested: unknown,
  counted: (item: T) => boolean = () => true,
): CountryView<T> {
  const selected = typeof requested === "string" && names.has(requested) ? requested : null
  const codes = new Set([...items.flatMap(countriesOf), ...(selected ? [selected] : [])])
  return {
    selected,
    shown: selected ? items.filter((item) => countriesOf(item).includes(selected)) : [...items],
    total: items.filter(counted).length,
    options: [...codes]
      .map((code) => ({
        code,
        name: names.get(code) ?? code,
        count: items.filter((item) => counted(item) && countriesOf(item).includes(code)).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "en")),
  }
}
