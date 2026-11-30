import type { Db } from "@/lib/db/pool"
import { NO_ANSWER, type Place, type PlaceAnswer, type Places } from "@/lib/places"

type Row = Place & { input: string; match: "slug" | "name" | "postal" | "prefix" }

/** Most lookups a read may take before it is a bug: a search usually settles in two. */
const ROUNDS = 8

/**
 * Runs `read` (a parser, resolution) against the gazetteer without loading it (geo-expansion ticket 02, FR-054): what
 * `read` asks is answered in one indexed query (lookup_places, migration 0050), and `read` runs again with the answers
 * until it asks nothing new. A first run that answers nothing finds the inputs; the result is the run that knew every
 * answer. Each round is one query, failing as the pool fails (the public pool gives up after 2 seconds).
 */
export async function withPlaces<T>(db: Db, read: (places: Places) => T): Promise<T> {
  const answers = new Map<string, PlaceAnswer>()
  const named = new Map<string, Place>()
  const places = (missing: Set<string>): Places => ({
    answer: (input) => answers.get(input) ?? (missing.add(input), NO_ANSWER),
    place: (slug) => named.get(slug),
  })
  for (let round = 0; round < ROUNDS; round++) {
    const missing = new Set<string>()
    const result = read(places(missing))
    if (!missing.size) return result
    const { rows } = await db.query<Row>(
      `select input, id, slug, country, name_en, match from public.lookup_places($1) order by slug collate "C"`,
      [[...missing]],
    )
    for (const input of missing) answers.set(input, { slug: false, exact: [], prefix: [] })
    for (const { input, match, ...place } of rows) {
      named.set(place.slug, place)
      const answer = answers.get(input)!
      if (match === "slug") answer.slug = true
      else answer[match === "prefix" ? "prefix" : "exact"].push(place.slug)
    }
  }
  throw new Error(`Place lookup did not settle in ${ROUNDS} rounds`)
}
