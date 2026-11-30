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
 * knew every answer. A read that still asks after LOOKUPS lookups gets its value with what it asked last read as no
 * place (and monitoring hears of it), never an error. Each lookup fails as the pool fails (the public pool gives up
 * after 2 s).
 *
 * The search's country (ticket 03): a parser that reads a map view tells it (`Places.view`); the country whose coverage
 * polygon holds the view's centre (country_at, none when several or none do) is read in the same query, once, and only
 * when an input has a digit (a postal code can need it). The lookup then puts that country's places first. An input
 * asked with another country (`exact(input, country)`, a code beside a place of that country) is looked up with that
 * country first, in a query of its own in the same round. An input read in one country only (`inCountry`, ticket 08)
 * is looked up with that `country_code`, the start of its names too, in a query of its own; its answers are kept under
 * "=<code>".
 */
export async function withPlaces<T>(
  db: Db,
  read: (places: Places) => T,
): Promise<{ value: T; place: Named }> {
  // Answers by the country they were looked up with first: "" is the search's own.
  const answers = new Map<string, Map<string, PlaceAnswer & { full: boolean }>>()
  const answered = (first: string) => answers.get(first) ?? new Map()
  const named = new Map<string, Place>()
  const place: Named = (slug) => named.get(slug)
  let viewed: Box | undefined
  const view = (box: Box) => {
    viewed = box
  }
  let country: string | undefined
  let located = false // the view's country was read
  for (let lookups = 0; ; lookups++) {
    const asks = new Map<string, { full: Set<string>; exact: Set<string> }>()
    const ask = (first: string) => {
      const known = asks.get(first)
      if (known) return known
      const fresh = { full: new Set<string>(), exact: new Set<string>() }
      asks.set(first, fresh)
      return fresh
    }
    const value = read({
      answer: (input) => {
        const known = answered("").get(input)
        if (known?.full) return known
        ask("").full.add(input)
        return NO_ANSWER
      },
      exact: (input, within) => {
        const first = within && within !== country ? within : ""
        const known = answered(first).get(input)
        if (known) return known
        ask(first).exact.add(input)
        return NO_ANSWER
      },
      inCountry: (input, only) => {
        const first = `=${only}`
        const known = answered(first).get(input)
        if (known) return known
        ask(first).full.add(input)
        return NO_ANSWER
      },
      place,
      country,
      view,
    })
    for (const { full, exact } of asks.values()) for (const input of full) exact.delete(input)
    if (!asks.size) return { value, place }
    if (lookups === LOOKUPS) {
      report({ event: "place_lookup_unsettled", level: "warning", lookups })
      return { value, place }
    }
    await Promise.all(
      [...asks].map(async ([first, { full, exact }]) => {
        const inputs = [...exact, ...full]
        const only = first.startsWith("=") ? first.slice(1) : null
        const box =
          !first && !located && inputs.some((input) => /\d/.test(input)) ? viewed : undefined
        const centre = box ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] : [null, null]
        // Most populous first, then by slug (lookup_places orders each kind so before its cap). One row with no input
        // carries the view's country when nothing matched.
        const { rows } = await db.query<Row>(
          `with v as (select coalesce($5::text, public.country_at($3, $4)) as country)
           select l.input, l.id, l.slug, l.country, l.name_en, l.region, l.country_name, l.match,
                  v.country as view_country
           from v left join lateral public.lookup_places($1, $2, country_code => $6, search_country => v.country) l
             on true
           order by l.population desc nulls last, l.slug collate "C"`,
          [[...exact], [...full], ...centre, only ?? (first || country || null), only],
        )
        if (box) {
          located = true
          country = rows[0]?.view_country ?? undefined
        }
        const lists = new Map<
          string,
          { slug: boolean; exact: string[]; prefix: string[]; postal: boolean }
        >()
        for (const input of inputs)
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
        const known = answers.get(first) ?? new Map()
        answers.set(first, known)
        for (const [input, list] of lists)
          known.set(
            input,
            Object.freeze({
              slug: list.slug,
              exact: Object.freeze(list.exact),
              prefix: Object.freeze(list.prefix),
              postal: list.postal,
              full: full.has(input),
            }),
          )
      }),
    )
  }
}
