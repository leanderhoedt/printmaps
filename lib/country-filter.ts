/*
 * Geo-expansion ticket 08 (ADR-0012 §10): the country filter of the admin queues, URL state (`?country=NL`) applied on
 * the server. Pure. `countriesOf`: a record's countries (an import batch may have several, a record none); `counted`:
 * what an option's count counts (what waits). Only a code the atlas has a country for filters.
 */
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
