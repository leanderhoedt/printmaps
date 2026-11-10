import type { Db } from "@/lib/db/pool"
import type { PlaceNames } from "@/lib/places"

export type GazetteerPlace = PlaceNames & { id: string; country: string }

/** Every place in the gazetteer (FR-054). Null when the read fails. */
export async function readGazetteer(db: Db): Promise<GazetteerPlace[] | null> {
  try {
    const { rows } = await db.query<GazetteerPlace>(
      `select id, slug, country, name_en, name_nl, name_fr, name_de, aliases, postal_codes
       from public.places order by slug`,
    )
    return rows
  } catch {
    return null
  }
}
