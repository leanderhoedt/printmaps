import { describe, expect, it, vi } from "vitest"

import type { Db } from "../../lib/db/pool"
import { withPlaces } from "../../lib/gazetteer"
import { report } from "../../lib/monitoring"
import { exactPlaces, resolvePlace } from "../../lib/places"

// Geo-expansion ticket 02: a read runs against the answers to what it asks, one lookup per round, until it asks
// nothing new. The lookup itself is tested against the database in tests/integration/place-lookup.test.ts.
vi.mock("../../lib/monitoring", () => ({ report: vi.fn() }))
const PLACE = { id: "a1", slug: "ghent", country: "BE", name_en: "Ghent" }
/** A database that knows Gent, and records what each lookup asked: [exact only, with prefixes]. */
const fakeDb = () => {
  const asked: [string[], string[]][] = []
  const db = {
    query: async (_sql: string, [exact, full]: [string[], string[]]) => {
      asked.push([exact, full])
      return {
        rows: [...exact, ...full].flatMap((input) =>
          input === "Gent" ? [{ ...PLACE, input, match: "name" }] : [],
        ),
      }
    },
  } as unknown as Db
  return { db, asked }
}

describe("withPlaces", () => {
  it("answers what a read asks in one lookup, then reads again; the places it named stay readable", async () => {
    const { db, asked } = fakeDb()
    const { value, place } = await withPlaces(db, (places) => ({
      found: resolvePlace("Gent", places),
      unknown: resolvePlace("Nowhere", places),
    }))
    expect(value).toEqual({
      found: { place: "ghent", suggestions: [] },
      unknown: { suggestions: [] },
    })
    expect(place("ghent")).toEqual(PLACE)
    expect(asked).toEqual([[[], ["Gent", "Nowhere"]]])
  })

  it("asks for no start of a name when the read wants exact names only", async () => {
    const { db, asked } = fakeDb()
    const { value } = await withPlaces(db, (places) => [
      exactPlaces("Gent", places),
      exactPlaces("Gent print", places),
      resolvePlace("print", places),
    ])
    expect(value).toEqual([["ghent"], [], { suggestions: [] }])
    expect(asked).toEqual([[["Gent", "Gent print"], ["print"]]])
  })

  it("gives frozen answers", async () => {
    const { db } = fakeDb()
    const { value } = await withPlaces(db, (places) => places.answer("Gent"))
    expect(Object.isFrozen(value) && Object.isFrozen(value.exact)).toBe(true)
  })

  it("asks again when an answer leads to a new input; a read that never settles reads the rest as no place", async () => {
    const { db, asked } = fakeDb()
    const { value } = await withPlaces(db, (places) =>
      resolvePlace("Gent", places).place ? resolvePlace("Ghent 9000", places) : null,
    )
    expect(value).toEqual({ suggestions: [] })
    expect(asked).toEqual([
      [[], ["Gent"]],
      [[], ["Ghent 9000"]],
    ])
    let n = 0
    asked.length = 0
    const restless = await withPlaces(db, (places) => resolvePlace(`input ${n++}`, places))
    expect(restless.value).toEqual({ suggestions: [] })
    expect(asked).toHaveLength(3) // three lookups, then what it asks reads as no place
    expect(report).toHaveBeenCalledWith(
      expect.objectContaining({ event: "place_lookup_unsettled", level: "warning" }),
    )
  })
})
