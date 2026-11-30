import { afterAll, describe, expect, it } from "vitest"

import { withPlaces } from "../../lib/gazetteer"
import { resolvePlace } from "../../lib/places"
import { testDb } from "../support/db"

// Ticket 05 (FR-054; TEST-SEAMS S1 place parsing, S8 gazetteer seed, S10 shop write checks) on the Neon schema
// (ticket 82) and the labelled fixture gazetteer in db/seed.sql. The alias collision with the taxonomy is tested in
// taxonomy-sync.test.ts. Every row written here is deleted at the end.
const db = testDb()
type Row = Record<string, unknown>
/** A write as the migration owner, reporting the database's error instead of throwing. */
const write = async (sql: string, values: unknown[] = []) => {
  try {
    return { error: null, data: (await db.pools.admin.query(sql, values)).rows }
  } catch (e) {
    const { code, message } = e as { code: string; message: string }
    return { error: { code, message }, data: null }
  }
}
const insert = (table: string, row: Row) => {
  const columns = Object.keys(row)
  return write(
    `insert into public.${table} (${columns.join(", ")})
     values (${columns.map((_, i) => `$${i + 1}`).join(", ")}) returning *`,
    Object.values(row),
  )
}
const updateShop = (slug: string, set: Row) => {
  const columns = Object.keys(set)
  return write(
    `update public.shops set ${columns.map((c, i) => `${c} = $${i + 2}`).join(", ")} where slug = $1`,
    [slug, ...Object.values(set)],
  )
}

const GHENT = "a0000000-0000-4000-8000-000000000001"
const ROTTERDAM = "a0000000-0000-4000-8000-000000000005"
const FIXTURE_SOURCE = "b0000000-0000-4000-8000-000000000002"
const point = (lng: number, lat: number) => `SRID=4326;POINT(${lng} ${lat})`
const D01 = { lng: 3.731, lat: 51.0555 } // inside Ghent

const shop = (slug: string, fields: Row) =>
  insert("shops", {
    slug: `tap-gazetteer-${slug}`,
    name: `Tap gazetteer ${slug}`,
    place_id: GHENT,
    location_precision: "exact",
    is_demo: true,
    ...fields,
  })
afterAll(async () => {
  await db.asAdmin("delete from public.shops where slug like 'tap-gazetteer-%'")
  await db.asAdmin("delete from public.places where slug like 'tap-%'")
  await db.end()
})

describe("place resolution against the fixture gazetteer (FR-054.2)", () => {
  it("resolves names, official names, exonyms and postal codes; ambiguous input only suggests", async () => {
    const resolve = (input: string) =>
      withPlaces(db.pools.public, (places) => resolvePlace(input, places)).then((r) => r.value)
    for (const [inputs, slug] of [
      [["Gent", "Gand", "Ghent", "9000"], "ghent"],
      [["Bruxelles", "Brussel", "Brussels", "1000"], "brussels"],
      [["Antwerpen", "Anvers", "2018"], "antwerp"],
      [["Liège", "Liege", "Luik", "Lüttich", "4000"], "liege"],
      [["Rotterdam", "3011 AB"], "rotterdam"],
    ] as const)
      for (const input of inputs)
        expect(await resolve(input), input).toEqual({ place: slug, suggestions: [] })
    expect(await resolve("Bru")).toEqual({ suggestions: ["brussels"] }) // a prefix never matches by itself
    expect(await resolve("Mechelen")).toEqual({ suggestions: [] })
  })
})

describe("the gazetteer schema (FR-054.1, .5)", () => {
  it("records the source of every place with licence, version and attribution; fixtures are labelled", async () => {
    const data = await db.asAdmin<{ slug: string; land_area_km2: number; sources: Row }>(
      `select p.slug, p.land_area_km2,
              json_build_object('name', s.name, 'license', s.license, 'version', s.version,
                                'attribution', s.attribution) as sources
       from public.places p join public.sources s on s.id = p.source_id
       where p.slug not like 'tap-%' order by p.slug`,
    )
    expect(data.map((p) => p.slug)).toEqual(["antwerp", "brussels", "ghent", "liege", "rotterdam"])
    for (const { slug, land_area_km2, sources } of data) {
      expect(land_area_km2, slug).toBeGreaterThan(0)
      expect(sources, slug).toEqual({
        name: "Fixture gazetteer (labelled, local only)",
        license: expect.stringContaining("not a licensed gazetteer"),
        version: "fixture-2026-10-31",
        attribution: "Print Shop Atlas test fixtures",
      })
    }
  })

  it("rejects a land area of 0, a place without an official name and a malformed postal code", async () => {
    const base = {
      country: "BE",
      municipality: "Test",
      name_en: "Test",
      name_nl: "Test",
      reference_point: point(4, 51),
      land_area_km2: 10,
      source_id: FIXTURE_SOURCE,
    }
    // The base row is valid, so each case fails on its own constraint.
    expect((await insert("places", { ...base, slug: "tap-valid" })).error).toBeNull()
    const cases: [string, Row, string][] = [
      ["tap-zero-area", { land_area_km2: 0 }, "places_land_area_km2_check"],
      ["tap-no-official-name", { name_nl: null }, "places_official_name"],
      // Ticket 03: a generic shape (any country's code, as stored: upper case, no spaces); each country's format is
      // its countries row's (tests/integration/same-named-places.test.ts).
      ["tap-bad-postal-code", { postal_codes: ["9000 ab"] }, "places_postal_codes_format"],
      ["tap-empty-postal-code", { postal_codes: [""] }, "places_postal_codes_format"],
    ]
    for (const [slug, change, constraint] of cases) {
      const { error } = await insert("places", { ...base, slug, ...change })
      expect(error?.code, slug).toBe("23514")
      expect(error?.message, slug).toContain(constraint)
    }
  })

  it("holds a Netherlands place in the same schema (spec §0.3)", async () => {
    const [data] = await db.asPublic(
      `select country, region, province, municipality, name_nl, postal_codes
       from public.places where slug = 'rotterdam'`,
    )
    expect(data).toEqual({
      country: "NL",
      region: "South Holland", // the province, as the loader writes Dutch places (ticket 04)
      province: null,
      municipality: "Rotterdam",
      name_nl: "Rotterdam",
      postal_codes: ["3011", "3012", "3013", "3014", "3015", "3016"],
    })
  })
})

describe("shop writes fit their place (FR-054.3)", () => {
  it("accepts a postal code of the place and a point inside Belgium", async () => {
    const { error } = await shop("valid", {
      postal_code: "9000",
      location: point(D01.lng, D01.lat),
    })
    expect(error).toBeNull()
  })

  it("stores postal codes in their country's format", async () => {
    await shop("be-code", { postal_code: " 9000 " })
    await shop("nl-code", { place_id: ROTTERDAM, postal_code: "3011ab" })
    const data = await db.asAdmin(
      `select slug, postal_code from public.shops
       where slug in ('tap-gazetteer-be-code', 'tap-gazetteer-nl-code') order by slug`,
    )
    expect(data).toEqual([
      { slug: "tap-gazetteer-be-code", postal_code: "9000" },
      { slug: "tap-gazetteer-nl-code", postal_code: "3011 AB" },
    ])
  })

  it("allows 2 km for the generalised boundary: 0.6 km over the border passes, 6 km does not", async () => {
    expect((await shop("wattrelos", { location: point(3.216, 50.701) })).error).toBeNull()
    const { error } = await shop("roosendaal", { location: point(4.465, 51.53) })
    expect(error?.message).toMatch(/^The map point .* is outside BE\.$/)
  })

  it("never echoes a stored point to a writer who did not send it", async () => {
    // A test-only second coverage country: a small box around Rotterdam, removed at the end of the test.
    const box = "SRID=4326;POLYGON((4.3 51.8,4.7 51.8,4.7 52.0,4.3 52.0,4.3 51.8))"
    await insert("coverage_areas", { country: "NL", boundary: box, source_id: FIXTURE_SOURCE })
    try {
      await shop("moved", { location: point(D01.lng, D01.lat) })
      const { error } = await updateShop("tap-gazetteer-moved", { place_id: ROTTERDAM })
      expect(error?.message).toBe("The stored map point is outside NL.")
    } finally {
      await db.asAdmin("delete from public.coverage_areas where country = 'NL'")
    }
  })

  it("leaves an unknown place to the foreign key", async () => {
    const { error } = await shop("unknown-place", {
      place_id: "a0000000-0000-4000-8000-0000000000ff",
      postal_code: "9000",
    })
    expect(error?.code).toBe("23503")
  })

  it.each([
    [
      "a postal code of another place",
      { postal_code: "2000" },
      /^Postal code 2000 is not in Ghent\.$/,
    ],
    [
      "a postal code with extra digits",
      { postal_code: "90001" },
      /^Postal code 90001 is not in Ghent\.$/,
    ],
    [
      "a postal code with a prefix",
      { postal_code: "B-9000" },
      /^Postal code B-9000 is not in Ghent\.$/,
    ],
    [
      "an NL-style code for a BE place",
      { postal_code: "9000 AB" },
      /^Postal code 9000 AB is not in Ghent\.$/,
    ],
    [
      "swapped latitude and longitude, with its own message",
      { location: point(D01.lat, D01.lng) },
      /^Latitude and longitude look swapped: latitude 3\.731, longitude 51\.0555 is outside BE/,
    ],
    [
      "a point outside Belgium (Paris)",
      { location: point(2.3522, 48.8566) },
      /^The map point .* is outside BE\.$/,
    ],
    [
      "a map point for a place outside the coverage countries",
      { place_id: ROTTERDAM, location: point(4.4792, 51.9225) },
      /Rotterdam \(NL\) is outside the coverage countries/,
    ],
  ])("rejects %s", async (_case, fields, message) => {
    const { error } = await shop("rejected", fields)
    expect(error?.code).toBe("23514")
    expect(error?.message).toMatch(message)
  })

  it("checks updates too, and lets a shop outside the coverage countries be listed without a point", async () => {
    await shop("update", { postal_code: "9000" })
    const { error } = await updateShop("tap-gazetteer-update", { postal_code: "1000" })
    expect(error?.message).toMatch(/Postal code 1000 is not in Ghent/)
    expect(
      (await shop("nl-no-point", { place_id: ROTTERDAM, postal_code: "3011 AB" })).error,
    ).toBeNull()
  })
})
