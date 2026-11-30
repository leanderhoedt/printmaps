import type { Db } from "@/lib/db/pool"
import { report } from "@/lib/monitoring"
import { NO_ANSWER, type Place, type PlaceAnswer, type Places } from "@/lib/places"

type Row = Place & {
  input: string
  match: "slug" | "name" | "postal" | "prefix"
  view_country: string | null
}
/** The places a read's answers named, by slug: what a page shows of them after the read. */
export type Named = Places["place"]

/** Most lookups one read takes (a search takes one); what it asks after that reads as no place. */
const LOOKUPS = 3

/**
 * Runs `read` (a parser, resolution) against the gazetteer without loading it (geo-expansion ticket 02, FR-054): what
 * `read` asks is answered in one indexed query (lookup_places, migrations 0050 and 0051), and `read` runs again with
 * the answers until it asks nothing new. A first run that answers nothing finds the inputs; the value is the run that
 * knew every answer. A read that still asks after LOOKUPS lookups gets its value with what it asked last read as no place (and
 * monitoring hears of it), never an error. Each lookup fails as the pool fails (the public pool gives up after 2 s).
 * `view`: the map's view (west, south, east, north); the country its centre lies in, by the coverage polygons, is the
 * search's country (`Places.country`: a bare postal code resolves there first, ticket 03), read once in the same query.
 */
export async function withPlaces<T>(
  db: Db,
  read: (places: Places) => T,
  view?: readonly [number, number, number, number] | null,
): Promise<{ value: T; place: Named }> {
  const answers = new Map<string, PlaceAnswer & { full: boolean }>()
  const named = new Map<string, Place>()
  const place: Named = (slug) => named.get(slug)
  const centre = view ? [(view[0] + view[2]) / 2, (view[1] + view[3]) / 2] : [null, null]
  let country: string | undefined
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
      country,
    })
    for (const input of full) exact.delete(input)
    if (!full.size && !exact.size) return { value, place }
    if (lookups === LOOKUPS) {
      report({ event: "place_lookup_unsettled", level: "warning", lookups })
      return { value, place }
    }
    // Most populous first, then by slug (lookup_places orders each kind so before its cap).
    const { rows } = await db.query<Row>(
      `select l.input, l.id, l.slug, l.country, l.name_en, l.region, l.country_name, l.match,
              (select public.country_at($3, $4)) as view_country
       from public.lookup_places($1, $2) l
       order by l.population desc nulls last, l.slug collate "C"`,
      [[...exact], [...full], ...centre],
    )
    const lists = new Map<
      string,
      { slug: boolean; exact: string[]; prefix: string[]; postal: boolean }
    >()
    for (const input of [...exact, ...full])
      lists.set(input, { slug: false, exact: [], prefix: [], postal: false })
    for (const { input, match, view_country, ...found } of rows) {
      country = view_country ?? undefined
      named.set(found.slug, found)
      const list = lists.get(input)!
      if (match === "slug") list.slug = true
      else list[match === "prefix" ? "prefix" : "exact"].push(found.slug)
      if (match === "postal") list.postal = true
    }
    for (const [input, list] of lists)
      answers.set(
        input,
        Object.freeze({
          slug: list.slug,
          exact: Object.freeze(list.exact),
          prefix: Object.freeze(list.prefix),
          postal: list.postal,
          full: full.has(input),
        }),
      )
  }
}
