import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/db/types"
import type { PlaceNames } from "@/lib/places"

export type GazetteerPlace = PlaceNames & { id: string }

const PAGE = 1000 // the API returns at most 1000 rows at a time (supabase/config.toml max_rows)

/** Every place in the gazetteer (FR-054), read in pages. Null when a read fails. */
export async function readGazetteer(
  db: SupabaseClient<Database>,
): Promise<GazetteerPlace[] | null> {
  const places: GazetteerPlace[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("places")
      .select("id, slug, name_en, name_nl, name_fr, name_de, aliases, postal_codes")
      .order("slug")
      .range(from, from + PAGE - 1)
    if (error) return null
    places.push(...data)
    if (data.length < PAGE) return places
  }
}
