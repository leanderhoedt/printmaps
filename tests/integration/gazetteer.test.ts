import { createClient } from "@supabase/supabase-js"
import { afterAll, describe, expect, it } from "vitest"

import type { Database } from "../../lib/db/types"
import { resolvePlace } from "../../lib/places"

// Ticket 05 (FR-054; TEST-SEAMS S1 place parsing, S8 gazetteer seed, S10 shop write checks) against the local stack
// and the labelled fixture gazetteer in supabase/seed.sql. The alias collision with the taxonomy is tested in
// taxonomy-sync.test.ts. Every row written here is deleted at the end.
const API_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const service = createClient<Database>(API_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, options)
const anon = createClient<Database>(API_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options)

const GHENT = "a0000000-0000-4000-8000-000000000001"
const ROTTERDAM = "a0000000-0000-4000-8000-000000000005"
const FIXTURE_SOURCE = "b0000000-0000-4000-8000-000000000002"
const point = (lng: number, lat: number) => `SRID=4326;POINT(${lng} ${lat})`
const D01 = { lng: 3.731, lat: 51.0555 } // inside Ghent

const shop = (slug: string, fields: Partial<Database["public"]["Tables"]["shops"]["Insert"]>) =>
  service
    .from("shops")
    .insert({
      slug: `tap-gazetteer-${slug}`,
      name: `Tap gazetteer ${slug}`,
      place_id: GHENT,
      location_precision: "exact",
      is_demo: true,
      ...fields,
    })
    .select("slug")
afterAll(async () => {
  await service.from("shops").delete().like("slug", "tap-gazetteer-%")
  await service.from("places").delete().like("slug", "tap-%")
})

describe("place resolution against the fixture gazetteer (FR-054.2)", () => {
  it("resolves names, official names, exonyms and postal codes; ambiguous input only suggests", async () => {
    const { data: places, error } = await anon
      .from("places")
      .select("slug, name_en, name_nl, name_fr, name_de, aliases, postal_codes")
    expect(error).toBeNull()
    const resolve = (input: string) => resolvePlace(input, places!)
    for (const [inputs, slug] of [
      [["Gent", "Gand", "Ghent", "9000"], "ghent"],
      [["Bruxelles", "Brussel", "Brussels", "1000"], "brussels"],
      [["Antwerpen", "Anvers", "2018"], "antwerp"],
      [["Liège", "Liege", "Luik", "Lüttich", "4000"], "liege"],
      [["Rotterdam", "3011 AB"], "rotterdam"],
    ] as const)
      for (const input of inputs)
        expect(resolve(input), input).toEqual({ place: slug, suggestions: [] })
    expect(resolve("Bru")).toEqual({ suggestions: ["brussels"] }) // a prefix never matches by itself
    expect(resolve("Mechelen")).toEqual({ suggestions: [] })
  })
})

describe("the gazetteer schema (FR-054.1, .5)", () => {
  it("records the source of every place with licence, version and attribution; fixtures are labelled", async () => {
    const { data } = await service
      .from("places")
      .select("slug, land_area_km2, sources(name, license, version, attribution)")
      .not("slug", "like", "tap-%")
      .order("slug")
    expect(data!.map((p) => p.slug)).toEqual(["antwerp", "brussels", "ghent", "liege", "rotterdam"])
    for (const { slug, land_area_km2, sources } of data!) {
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
    expect((await service.from("places").insert({ ...base, slug: "tap-valid" })).error).toBeNull()
    const cases: [string, Partial<Database["public"]["Tables"]["places"]["Insert"]>, string][] = [
      ["tap-zero-area", { land_area_km2: 0 }, "places_land_area_km2_check"],
      ["tap-no-official-name", { name_nl: null }, "places_official_name"],
      ["tap-bad-postal-code", { postal_codes: ["90000"] }, "places_postal_codes_format"],
      ["tap-empty-postal-code", { postal_codes: [""] }, "places_postal_codes_format"],
    ]
    for (const [slug, change, constraint] of cases) {
      const { error } = await service.from("places").insert({ ...base, slug, ...change })
      expect(error?.code, slug).toBe("23514")
      expect(error?.message, slug).toContain(constraint)
    }
  })

  it("holds a Netherlands place in the same schema (spec §0.3)", async () => {
    const { data } = await anon
      .from("places")
      .select("country, region, province, municipality, name_nl, postal_codes")
      .eq("slug", "rotterdam")
      .single()
    expect(data).toEqual({
      country: "NL",
      region: null,
      province: "South Holland",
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
    const { data } = await service
      .from("shops")
      .select("slug, postal_code")
      .in("slug", ["tap-gazetteer-be-code", "tap-gazetteer-nl-code"])
      .order("slug")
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
    await service
      .from("coverage_areas")
      .insert({ country: "NL", boundary: box, source_id: FIXTURE_SOURCE })
    try {
      await shop("moved", { location: point(D01.lng, D01.lat) })
      const { error } = await service
        .from("shops")
        .update({ place_id: ROTTERDAM })
        .eq("slug", "tap-gazetteer-moved")
      expect(error?.message).toBe("The stored map point is outside NL.")
    } finally {
      await service.from("coverage_areas").delete().eq("country", "NL")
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
    const { error } = await service
      .from("shops")
      .update({ postal_code: "1000" })
      .eq("slug", "tap-gazetteer-update")
    expect(error?.message).toMatch(/Postal code 1000 is not in Ghent/)
    expect(
      (await shop("nl-no-point", { place_id: ROTTERDAM, postal_code: "3011 AB" })).error,
    ).toBeNull()
  })
})
