import { describe, expect, it } from "vitest"

import type { Db } from "../../lib/db/pool"
import { withPlaces } from "../../lib/gazetteer"
import { resolvePlace } from "../../lib/places"

// Geo-expansion ticket 02: a read runs against the answers to what it asks, one lookup per round, until it asks
// nothing new. The lookup itself is tested against the database in tests/integration/place-lookup.test.ts.
const PLACE = { id: "a1", slug: "ghent", country: "BE", name_en: "Ghent" }
const fakeDb = () => {
  const asked: string[][] = []
  const db = {
    query: async (_sql: string, [inputs]: [string[]]) => {
      asked.push(inputs)
      return {
        rows: inputs.flatMap((input) =>
          input === "Gent" ? [{ ...PLACE, input, match: "name" }] : [],
        ),
      }
    },
  } as unknown as Db
  return { db, asked }
}

describe("withPlaces", () => {
  it("answers what a read asks in one lookup, then reads again with the answers", async () => {
    const { db, asked } = fakeDb()
    const result = await withPlaces(db, (places) => {
      const found = resolvePlace("Gent", places)
      return { found, unknown: resolvePlace("Nowhere", places), place: places.place("ghent") }
    })
    expect(result).toEqual({
      found: { place: "ghent", suggestions: [] },
      unknown: { suggestions: [] },
      place: PLACE,
    })
    expect(asked).toEqual([["Gent", "Nowhere"]])
  })

  it("asks again when an answer leads the read to a new input, and gives up on a read that never settles", async () => {
    const { db, asked } = fakeDb()
    const then = await withPlaces(db, (places) =>
      resolvePlace("Gent", places).place ? resolvePlace("Ghent 9000", places) : null,
    )
    expect(then).toEqual({ suggestions: [] })
    expect(asked).toEqual([["Gent"], ["Ghent 9000"]])
    let n = 0
    await expect(withPlaces(db, (places) => places.answer(`input ${n++}`))).rejects.toThrow(
      /did not settle/,
    )
  })
})
