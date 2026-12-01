import type { Db } from "@/lib/db/pool"
import type { Box } from "@/lib/discovery/query"

/** A country the atlas has rules for (`countries`, migration 0049), by its English name. */
export type Country = { code: string; name: string }

/** Every one, by name; public reference data (read as atlas_public). */
export async function listCountries(db: Db): Promise<Country[]> {
  const { rows } = await db.query<Country>(
    "select code, name_en as name from public.countries order by name_en",
  )
  return rows
}

/**
 * The countries with published shops (actual directory coverage, ADR-0012 §2), which the map marks and names. Not
 * cached, as the search: a suppressed listing's country leaves at once (FR-048).
 */
export async function publishedCountries(db: Db): Promise<Country[]> {
  const { rows } = await db.query<Country>(
    `select code, name_en as name from public.countries
     where code in (select country from public.public_shops)
     order by code`,
  )
  return rows
}

/** The countries whose distances read in miles (`distance_unit`, ADR-0012 §8; public reference data). */
export async function mileCountries(db: Db): Promise<Set<string>> {
  const { rows } = await db.query<{ code: string }>(
    "select code from public.countries where distance_unit = 'mi'",
  )
  return new Set(rows.map((r) => r.code))
}

/** The country a map view's centre lies in (country_at, migration 0051), or none when no polygon or several hold it. */
export async function viewCountry(db: Db, [west, south, east, north]: Box): Promise<string | null> {
  const { rows } = await db.query<{ code: string | null }>(
    "select public.country_at($1, $2) as code",
    [(west + east) / 2, (south + north) / 2],
  )
  return rows[0]?.code ?? null
}

/** Each country's name by its code. */
export const countryNames = async (db: Db) =>
  new Map((await listCountries(db)).map((c) => [c.code, c.name]))
