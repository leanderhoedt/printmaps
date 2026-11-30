import "server-only"

import type { Account } from "@/lib/claims"
import { countryNames } from "@/lib/countries"
import { byCountry, type CountryView } from "@/lib/country-filter"
import { appDb, publicDb, type Db } from "@/lib/db/pool"

/*
 * Geo-expansion ticket 08 (ADR-0012 §10; migration 0055): the country of listings, nominations and import batches, for
 * the admin queues' country filter. A batch has one entry per country its listings are in. Null when the session is
 * refused (the page sends the visitor to step up).
 */
export type RecordCountries = Map<string, string[]>

export async function staffRecordCountries(
  db: Db,
  staff: Account,
  ids: string[],
): Promise<RecordCountries | null> {
  try {
    const { rows } = await db.query<{ id: string; country: string }>(
      "select id, country from public.staff_record_countries($1, $2, $3)",
      [staff.userId, staff.sessionToken, ids],
    )
    const countries: RecordCountries = new Map()
    for (const { id, country } of rows) countries.set(id, [...(countries.get(id) ?? []), country])
    return countries
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

/**
 * An admin queue filtered to the URL's `?country=`, with each country's count of what `counted` says (lib/country-filter).
 * `idOf`: the listing, nomination or batch whose country a record has. Null when the session is refused.
 */
export async function filterByCountry<T>(
  staff: Account,
  items: T[],
  idOf: (item: T) => string,
  requested: unknown,
  counted?: (item: T) => boolean,
): Promise<CountryView<T> | null> {
  const [countries, names] = await Promise.all([
    staffRecordCountries(appDb(), staff, [...new Set(items.map(idOf))]),
    countryNames(publicDb()),
  ])
  if (!countries) return null
  return byCountry(items, (item) => countries.get(idOf(item)) ?? [], names, requested, counted)
}
