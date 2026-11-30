import type { Db } from "@/lib/db/pool"
import { report } from "@/lib/monitoring"
import { NO_ANSWER, type Place, type PlaceAnswer, type Places } from "@/lib/places"

type Row = Place & {
  input: string | null
  match: "slug" | "name" | "postal" | "prefix"
  view_country: string | null
}
type Box = readonly [number, number, number, number]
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
 * The search's country (ticket 03): a parser that reads a map view tells it (`Places.view`); the country whose coverage
 * polygon holds the view's centre (country_at, none when several or none do) is read in the same query, once, and only
 * when an input has a digit (a postal code can need it). The lookup then puts that country's places first.
 */
export async function withPlaces<T>(
  db: Db,
  read: (places: Places) => T,
): Promise<{ value: T; place: Named }> {
  const answers = new Map<string, PlaceAnswer & { full: boolean }>()
  const named = new Map<string, Place>()
  const place: Named = (slug) => named.get(slug)
  let viewed: Box | undefined
  const view = (box: Box) => {
    viewed = box
  }
  let country: string | undefined
  let located = false // the view's country was read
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
      view,
    })
    for (const input of full) exact.delete(input)
    if (!full.size && !exact.size) return { value, place }
    if (lookups === LOOKUPS) {
      report({ event: "place_lookup_unsettled", level: "warning", lookups })
      return { value, place }
    }
    const locate = !located && viewed && [...exact, ...full].some((input) => /\d/.test(input))
    const centre = locate
      ? [(viewed![0] + viewed![2]) / 2, (viewed![1] + viewed![3]) / 2]
      : [null, null]
    // Most populous first, then by slug (lookup_places orders each kind so before its cap). One row with no input
    // carries the view's country when nothing matched.
    const { rows } = await db.query<Row>(
      `with v as (select coalesce($5::text, public.country_at($3, $4)) as country)
       select l.input, l.id, l.slug, l.country, l.name_en, l.region, l.country_name, l.match, v.country as view_country
       from v left join lateral public.lookup_places($1, $2, search_country => v.country) l on true
       order by l.population desc nulls last, l.slug collate "C"`,
      [[...exact], [...full], ...centre, country ?? null],
    )
    if (locate) {
      located = true
      country = rows[0]?.view_country ?? undefined
    }
    const lists = new Map<
      string,
      { slug: boolean; exact: string[]; prefix: string[]; postal: boolean }
    >()
    for (const input of [...exact, ...full])
      lists.set(input, { slug: false, exact: [], prefix: [], postal: false })
    for (const row of rows) {
      const { input, match } = row
      if (input === null) continue
      const found: Place = {
        id: row.id,
        slug: row.slug,
        country: row.country,
        name_en: row.name_en,
        region: row.region,
        country_name: row.country_name,
      }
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
