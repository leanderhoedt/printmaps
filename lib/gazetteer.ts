import type { Db } from "@/lib/db/pool"
import { report } from "@/lib/monitoring"
import { NO_ANSWER, type Place, type PlaceAnswer, type Places } from "@/lib/places"

type Row = Place & { input: string; match: "slug" | "name" | "postal" | "prefix" }
/** The places a read's answers named, by slug: what a page shows of them after the read. */
export type Named = Places["place"]

/** Most lookups one read takes (a search takes one); what it asks after that reads as no place. */
const LOOKUPS = 3

/**
 * Runs `read` (a parser, resolution) against the gazetteer without loading it (geo-expansion ticket 02, FR-054): what
 * `read` asks is answered in one indexed query (lookup_places, migration 0050), and `read` runs again with the answers
 * until it asks nothing new. A first run that answers nothing finds the inputs; the value is the run that knew every
 * answer. A read that still asks after LOOKUPS lookups gets its value with what it asked last read as no place (and
 * monitoring hears of it), never an error. Each lookup fails as the pool fails (the public pool gives up after 2 s).
 */
export async function withPlaces<T>(
  db: Db,
  read: (places: Places) => T,
): Promise<{ value: T; place: Named }> {
  const answers = new Map<string, PlaceAnswer & { full: boolean }>()
  const named = new Map<string, Place>()
  const place: Named = (slug) => named.get(slug)
  for (let lookups = 0; ; lookups++) {
    const full = new Set<string>()
    const exact = new Set<string>()
    const value = read({
      answer: (input) => {
        const known = answers.get(input)
        if (known?.full) return known
        full.add(input)
        return NO_ANSWER
      },
      exact: (input) => {
        const known = answers.get(input)
        if (known) return known
        exact.add(input)
        return NO_ANSWER
      },
      place,
    })
    for (const input of full) exact.delete(input)
    if (!full.size && !exact.size) return { value, place }
    if (lookups === LOOKUPS) {
      report({ event: "place_lookup_unsettled", level: "warning", lookups })
      return { value, place }
    }
    const { rows } = await db.query<Row>(
      `select input, id, slug, country, name_en, match from public.lookup_places($1, $2)
       order by slug collate "C"`,
      [[...exact], [...full]],
    )
    const lists = new Map<string, { slug: boolean; exact: string[]; prefix: string[] }>()
    for (const input of [...exact, ...full])
      lists.set(input, { slug: false, exact: [], prefix: [] })
    for (const { input, match, ...found } of rows) {
      named.set(found.slug, found)
      const list = lists.get(input)!
      if (match === "slug") list.slug = true
      else list[match === "prefix" ? "prefix" : "exact"].push(found.slug)
    }
    for (const [input, list] of lists)
      answers.set(
        input,
        Object.freeze({
          slug: list.slug,
          exact: Object.freeze(list.exact),
          prefix: Object.freeze(list.prefix),
          full: full.has(input),
        }),
      )
  }
}
