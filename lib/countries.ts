import type { Db } from "@/lib/db/pool"

/** A country the atlas has rules for (`countries`, migration 0049), by its English name. */
export type Country = { code: string; name: string }

/** Every one, by name; public reference data (read as atlas_public). */
export async function listCountries(db: Db): Promise<Country[]> {
  const { rows } = await db.query<Country>(
    "select code, name_en as name from public.countries order by name_en",
  )
  return rows
}

/** Each country's name by its code. */
export const countryNames = async (db: Db) =>
  new Map((await listCountries(db)).map((c) => [c.code, c.name]))
