import { NextRequest } from "next/server"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { GET as suggest } from "../../app/api/search/suggest/route"
import { parseApiQuery } from "../../lib/discovery/api-query"
import { getFacetOptions } from "../../lib/discovery/facets"
import { NO_FACETS, parseQuery, searchFor } from "../../lib/discovery/query"
import { withPlaces } from "../../lib/gazetteer"
import { findPlacePage } from "../../lib/place-pages"
import { exactPlaces, findPlace, labelOf, resolvePlace, type Places } from "../../lib/places"
import { testDb } from "../support/db"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} })) // getFacetOptions, outside Next.js

// Geo-expansion ticket 03 (ADR-0012 §5, §6; D-084 §5, §6; FR-054.1–2, FR-007, FR-039): same-named places are told
// apart. Labelled `snp-` fixture places this file adds and deletes, in fixture rows for FR, US and BG it adds only when
// the database has none (and then deletes): Paris in France and in Texas, Portland in Oregon and in Maine, Sofia (1000
// like Brussels), Springfield in Illinois, and a region named Limburg in Belgium and in the Netherlands. Populations are
// rounded public figures; region codes are GeoNames' admin1 codes.
const db = testDb()
const FIXTURE_SOURCE = "b0000000-0000-4000-8000-000000000002"

const COUNTRIES = [
  ["FR", "France", "place", "^[0-9]{5}$", "33"],
  ["US", "United States", "review", "^[0-9]{5}$", "1"],
  ["BG", "Bulgaria", "place", "^[0-9]{4}$", "359"],
] as const
type Fixture = {
  slug: string
  country: string
  region: string
  code?: string
  name: string
  official: Record<string, string>
  population: number
  postal: string[]
  aliases?: string[]
}
const PLACES: Fixture[] = [
  {
    slug: "snp-paris",
    country: "FR",
    region: "Île-de-France",
    name: "Paris",
    official: { fr: "Paris" },
    population: 2_100_000,
    postal: ["75001", "75002"],
  },
  {
    slug: "snp-paris-texas-us",
    country: "US",
    code: "TX",
    region: "Texas",
    name: "Paris",
    official: { en: "Paris" },
    population: 25_000,
    postal: ["75460"],
  },
  {
    slug: "snp-portland-oregon-us",
    country: "US",
    code: "OR",
    region: "Oregon",
    name: "Portland",
    official: { en: "Portland" },
    population: 650_000,
    postal: ["97201"],
  },
  {
    slug: "snp-portland-maine-us",
    country: "US",
    code: "ME",
    region: "Maine",
    name: "Portland",
    official: { en: "Portland" },
    population: 68_000,
    postal: ["04101"],
  },
  {
    slug: "snp-springfield-illinois-us",
    country: "US",
    code: "IL",
    region: "Illinois",
    name: "Springfield",
    official: { en: "Springfield" },
    population: 114_000,
    postal: ["62701"],
  },
  {
    slug: "snp-sofia",
    country: "BG",
    region: "Sofia City",
    name: "Sofia",
    official: { bg: "София" },
    population: 1_290_000,
    postal: ["1000"],
    aliases: ["Sofiya"],
  },
  {
    slug: "snp-hasselt",
    country: "BE",
    region: "Limburg",
    name: "Hasselt",
    official: { nl: "Hasselt" },
    population: 80_000,
    postal: [],
  },
  {
    slug: "snp-maastricht",
    country: "NL",
    region: "Limburg",
    name: "Maastricht",
    official: { nl: "Maastricht" },
    population: 120_000,
    postal: [],
  },
]
const SLUGS = PLACES.map((p) => p.slug)
let added: string[] = []
const shops: string[] = []

beforeAll(async () => {
  await db.asAdmin("delete from public.shops where slug like 'snp-%'")
  await db.asAdmin("delete from public.places where slug like 'snp-%'")
  const rows = await db.asAdmin<{ code: string }>(
    `insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, address_format)
     select * from unnest($1::text[], $2::text[], $3::public.postal_check[], $4::text[], $5::text[]) as c,
            lateral (select '{place}, {postal} · {country}') f
     on conflict (code) do nothing returning code`,
    [0, 1, 2, 3, 4].map((i) => COUNTRIES.map((c) => c[i])),
  )
  added = rows.map((r) => r.code)
  for (const p of PLACES)
    await db.asAdmin(
      `insert into public.places (slug, country, region, region_code, name_en, official_names, population, postal_codes,
                                  aliases, municipality, reference_point, land_area_km2, source_id)
       values ($1, $2, $3, $10, $4, $5, $6, $7, $8, $4, 'SRID=4326;POINT(4 51)', 10, $9)`,
      [
        p.slug,
        p.country,
        p.region,
        p.name,
        JSON.stringify(p.official),
        p.population,
        p.postal,
        p.aliases ?? [],
        FIXTURE_SOURCE,
        p.code ?? null,
      ],
    )
  for (const place of ["snp-hasselt", "snp-maastricht"]) {
    const [row] = await db.asAdmin<{ id: string }>(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
       select $1, $2, id, 'city', 'published', true from public.places where slug = $3 returning id`,
      [`${place}-shop`, `Demo ${place}`, place],
    )
    shops.push(row!.id)
  }
})
afterAll(async () => {
  await db.asAdmin("delete from public.shops where id = any($1::uuid[])", [shops])
  await db.asAdmin("delete from public.places where slug = any($1)", [SLUGS])
  await db.asAdmin("delete from public.places where slug like 'snp-%'")
  await db.asAdmin("delete from public.countries where code = any($1)", [added])
  await db.end()
})

/** Reads as the server does, as the public role; `view`: the map's view, west, south, east, north. */
const read = <T>(fn: (places: Places) => T, view?: [number, number, number, number]) =>
  withPlaces(db.pools.public, (places) => {
    if (view) places.view?.(view)
    return fn(places)
  }).then((r) => r.value)
const labels = (slugs: readonly string[], places: Places) => slugs.map((s) => labelOf(s, places))
/** Places a test adds for itself, then deletes. */
const withPlacesAdded = async (sql: string, values: unknown[], test: () => Promise<void>) => {
  await db.asAdmin(sql, values)
  try {
    await test()
  } finally {
    await db.asAdmin("delete from public.places where slug like 'snp-extra-%'")
  }
}
const BELGIUM: [number, number, number, number] = [4.2, 50.7, 4.5, 50.9] // a view around Brussels

describe("same names in several places (ADR-0012 §6, D-084 §5)", () => {
  it("Paris and Portland suggest every place, most populous first, labelled, and never pick one", async () => {
    const [paris, portland, labelled] = await read((places) => [
      resolvePlace("Paris", places),
      resolvePlace("Portland", places),
      labels(
        [
          ...resolvePlace("Paris", places).suggestions,
          ...resolvePlace("Portland", places).suggestions,
        ],
        places,
      ),
    ])
    expect(paris).toEqual({ suggestions: ["snp-paris", "snp-paris-texas-us"] })
    expect(portland).toEqual({ suggestions: ["snp-portland-oregon-us", "snp-portland-maine-us"] })
    expect(labelled).toEqual([
      "Paris, Île-de-France, France",
      "Paris, Texas, United States",
      "Portland, Oregon, United States",
      "Portland, Maine, United States",
    ])
  })

  it("a label, or a name with its region or country, names one of them", async () => {
    const found = await read((places) =>
      [
        "Paris, Texas",
        "Paris, Texas, United States",
        "Portland, Maine",
        "paris, france",
        "Paris, Nowhere",
      ].map((input) => resolvePlace(input, places)),
    )
    expect(found.map((f) => f.place)).toEqual([
      "snp-paris-texas-us",
      "snp-paris-texas-us",
      "snp-portland-maine-us",
      "snp-paris",
      undefined,
    ])
    expect(await read((places) => exactPlaces("Portland, Oregon", places))).toEqual([
      "snp-portland-oregon-us",
    ])
    expect(await read((places) => findPlace("Paris, United States", places))).toEqual({
      place: "snp-paris-texas-us",
      suggestions: [],
    })
  })

  it("the search box reads a label as its place", async () => {
    const parsed = await read((places) => parseQuery({ q: "Paris, Texas" }, places, NO_FACETS))
    expect(parsed.query).toEqual({ place: "snp-paris-texas-us" })
    const ambiguous = await read((places) => parseQuery({ q: "Paris" }, places, NO_FACETS))
    expect(ambiguous.query.place).toBeUndefined()
    expect(ambiguous.suggestions).toEqual(["snp-paris", "snp-paris-texas-us"])
  })
})

describe("qualified names: a name with its region, region code or country (ADR-0012 §6)", () => {
  it("finds a place beyond the name's 20 most populous, read by name and region in the database", async () => {
    await withPlacesAdded(
      `insert into public.places (slug, country, region, name_en, official_names, population, municipality,
                                  reference_point, land_area_km2, source_id)
       select 'snp-extra-springfield-' || n, 'FR', 'Region ' || n, 'Springfield', '{"fr": "Springfield"}',
              1000000 + n, 'Springfield', 'SRID=4326;POINT(4 51)', 1, $1
       from generate_series(1, 21) n`,
      [FIXTURE_SOURCE],
      async () => {
        const [bare, named, coded, portland] = await read(
          (places) =>
            [
              resolvePlace("Springfield", places),
              resolvePlace("Springfield, Illinois", places),
              resolvePlace("Springfield, IL", places),
              ["Portland, OR", "Portland, ME", "portland, or, us"].map(
                (i) => resolvePlace(i, places).place,
              ),
            ] as const,
        )
        expect(bare.place).toBeUndefined()
        expect(bare.suggestions).toHaveLength(20)
        expect(bare.suggestions).not.toContain("snp-springfield-illinois-us") // 21 places are more populous
        expect(named).toEqual({ place: "snp-springfield-illinois-us", suggestions: [] })
        expect(coded).toEqual({ place: "snp-springfield-illinois-us", suggestions: [] })
        expect(portland).toEqual([
          "snp-portland-oregon-us",
          "snp-portland-maine-us",
          "snp-portland-oregon-us",
        ])
      },
    )
  })
})

describe("postal codes by country (FR-054.2 with Belgium as the search's country)", () => {
  it("1000 resolves in the search's country, and without one suggests each place with its country", async () => {
    const inBelgium = await read((places) => resolvePlace("1000", places), BELGIUM)
    expect(inBelgium).toEqual({ place: "brussels", suggestions: [] })
    const [anywhere, named] = await read((places) => {
      const found = resolvePlace("1000", places)
      return [found, labels(found.suggestions, places)] as const
    })
    expect(anywhere).toEqual({ suggestions: ["snp-sofia", "brussels"] })
    expect(named).toEqual([
      "Sofia, Sofia City, Bulgaria",
      "Brussels, Brussels-Capital Region, Belgium",
    ])
  })

  it("the FR-054.2 table holds with Belgium as the search's country", async () => {
    const cases = [
      [["Gent", "Gand", "Ghent", "9000"], "ghent"],
      [["Bruxelles", "Brussel", "Brussels", "1000"], "brussels"],
    ] as const
    const found = await read(
      (places) => cases.map(([inputs]) => inputs.map((input) => resolvePlace(input, places).place)),
      BELGIUM,
    )
    cases.forEach(([inputs, slug], i) =>
      inputs.forEach((input, j) => expect(found[i]![j], input).toBe(slug)),
    )
  })

  it("Explore and the API read a bare postal code in the view's country", async () => {
    const box = BELGIUM.join(",")
    const explore = await read(
      (places) => parseQuery({ q: "1000", bbox: box }, places, NO_FACETS),
      BELGIUM,
    )
    expect(explore.query.place).toBe("brussels")
    const nowhere = await read((places) => parseQuery({ q: "1000" }, places, NO_FACETS))
    expect(nowhere.query.place).toBeUndefined()
    expect(nowhere.suggestions).toEqual(["snp-sofia", "brussels"])
    const api = await read(
      (places) =>
        parseApiQuery(new URLSearchParams({ place: "1000", bbox: box }), places, NO_FACETS),
      BELGIUM,
    )
    expect("search" in api && api.search.place).toBe("brussels")
    const ambiguous = await read((places) =>
      parseApiQuery(new URLSearchParams({ place: "1000" }), places, NO_FACETS),
    )
    expect(ambiguous).toEqual({
      issues: [
        expect.objectContaining({
          param: "place",
          suggestions: ["snp-sofia", "brussels"],
          labels: ["Sofia, Sofia City, Bulgaria", "Brussels, Brussels-Capital Region, Belgium"],
        }),
      ],
    })
  })

  it("a postal code before or after a place is read in that place's country, with or without a view", async () => {
    const holland: typeof BELGIUM = [5.6, 51.8, 5.8, 51.9]
    for (const view of [undefined, BELGIUM, holland])
      for (const q of ["Brussels 1000", "1000 Brussels"]) {
        const parsed = await read((places) => parseQuery({ q }, places, NO_FACETS), view)
        expect(parsed.query, `${q} ${view}`).toEqual({ place: "brussels" })
        expect(parsed.suggestions, `${q} ${view}`).toEqual([])
      }
  })

  it("a named place's country wins over the view's, in either order, on a view of a country with the code", async () => {
    // A synthetic country with its own coverage polygon and a place listing 1000, as Switzerland's Lausanne does.
    await db.asAdmin(
      `insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, address_format)
       values ('QL', 'Lakeland', 'place', '^[0-9]{4}$', '995', '{place}, {postal} · {country}') on conflict do nothing`,
    )
    await db.asAdmin(
      `insert into public.coverage_areas (country, boundary, source_id)
       values ('QL', 'SRID=4326;POLYGON((10 10, 11 10, 11 11, 10 11, 10 10))', $1)`,
      [FIXTURE_SOURCE],
    )
    const lakeland: typeof BELGIUM = [10.4, 10.4, 10.6, 10.6]
    try {
      await withPlacesAdded(
        `insert into public.places (slug, country, name_en, official_names, postal_codes, municipality,
                                    reference_point, land_area_km2, source_id)
         values ('snp-extra-laketown', 'QL', 'Snplaketown', '{"en": "Snplaketown"}', '{1000}', 'Snplaketown',
                 'SRID=4326;POINT(10.5 10.5)', 1, $1)`,
        [FIXTURE_SOURCE],
        async () => {
          for (const q of ["1000 Brussels", "Brussels 1000"]) {
            const parsed = await read((places) => parseQuery({ q }, places, NO_FACETS), lakeland)
            expect(parsed.query, q).toEqual({ place: "brussels" })
          }
          const bare = await read(
            (places) => parseQuery({ q: "1000" }, places, NO_FACETS),
            lakeland,
          )
          expect(bare.query).toEqual({ place: "snp-extra-laketown" }) // no place named: the view's country
        },
      )
    } finally {
      await db.asAdmin("delete from public.coverage_areas where country = 'QL'")
      await db.asAdmin("delete from public.countries where code = 'QL'")
    }
  })

  it("never resolves a code that fits no country's rule: 9000AB is no Belgian code (a reviewed correction)", async () => {
    // Ticket 02 read any four digits and two letters by their digits, so "9000 AB" found Ghent; the write path never
    // accepted it (check_shop_place refuses "9000 AB" for a Ghent shop, tests/integration/gazetteer.test.ts). Each
    // country's rule now reads it: NL's pattern fits, no NL place has 9000, so it names no place.
    const found = await read((places) =>
      ["9000AB", "9000 AB", "9000 ab"].map((i) => resolvePlace(i, places)),
    )
    expect(found).toEqual([{ suggestions: [] }, { suggestions: [] }, { suggestions: [] }])
  })

  it("holds at most 20 places for a code, the search's country first, then by population", async () => {
    await withPlacesAdded(
      `insert into public.places (slug, country, region, name_en, official_names, population, postal_codes,
                                  municipality, reference_point, land_area_km2, source_id)
       select 'snp-extra-bg-' || n, 'BG', 'Sofia City', 'Snpbg' || n, '{"bg": "Snpbg"}', 2000000 + n, '{1000}',
              'Snpbg', 'SRID=4326;POINT(23 42)', 1, $1
       from generate_series(1, 21) n`,
      [FIXTURE_SOURCE],
      async () => {
        const anywhere = await read((places) => resolvePlace("1000", places))
        expect(anywhere.suggestions).toHaveLength(20)
        expect(anywhere.suggestions).not.toContain("brussels")
        expect(await read((places) => resolvePlace("1000", places), BELGIUM)).toEqual({
          place: "brussels",
          suggestions: [],
        })
        // Beside a place: the place's country's own codes, asked for when the 20 leave it out.
        for (const q of ["Brussels 1000", "1000 Brussels"])
          expect((await read((places) => parseQuery({ q }, places, NO_FACETS))).query, q).toEqual({
            place: "brussels",
          })
      },
    )
  })

  it("takes no country from a view whose centre two coverage polygons hold: never a silent pick", async () => {
    await db.asAdmin(
      `insert into public.countries (code, name_en, postal_check, calling_code, address_format)
       values ('QO', 'Overlapland', 'none', '996', '{place} · {country}') on conflict do nothing`,
    )
    await db.asAdmin(
      `insert into public.coverage_areas (country, boundary, source_id)
       values ('QO', 'SRID=4326;POLYGON((4 50.5, 4.7 50.5, 4.7 51, 4 51, 4 50.5))', $1)`,
      [FIXTURE_SOURCE],
    )
    try {
      const at = async (lng: number, lat: number) =>
        (
          await db.asPublic<{ c: string | null }>("select public.country_at($1, $2) as c", [
            lng,
            lat,
          ])
        )[0]!.c
      expect(await at(4.35, 50.8)).toBeNull() // Brussels: Belgium and the fixture both hold it
      expect(await at(3.72, 51.05)).toBe("BE") // Ghent: Belgium only
      expect(await at(-30, 10)).toBeNull() // no polygon
      expect(await read((places) => resolvePlace("1000", places), BELGIUM)).toEqual({
        suggestions: ["snp-sofia", "brussels"],
      })
    } finally {
      await db.asAdmin("delete from public.coverage_areas where country = 'QO'")
      await db.asAdmin("delete from public.countries where code = 'QO'")
    }
  })

  it("reads each country's format: NL 3011 AB, BE 9000, a US code under the review rule", async () => {
    const found = await read((places) =>
      ["3011 AB", "3011ab", "3011", "9000", "75460", "97201", "04101", "99999", "75001"].map(
        (input) => resolvePlace(input, places).place,
      ),
    )
    expect(found).toEqual([
      "rotterdam",
      "rotterdam",
      "rotterdam",
      "ghent",
      "snp-paris-texas-us",
      "snp-portland-oregon-us",
      "snp-portland-maine-us",
      undefined,
      "snp-paris",
    ])
  })
})

describe("official and alternative names (ADR-0012 §5)", () => {
  it("matches official names in any language and script, and aliases", async () => {
    const found = await read((places) =>
      ["София", "софия", "Sofiya", "Sofia"].map((input) => resolvePlace(input, places).place),
    )
    expect(found).toEqual(["snp-sofia", "snp-sofia", "snp-sofia", "snp-sofia"])
  })

  it("a place needs an official name: in a name column or in official_names", async () => {
    await expect(
      db.asAdmin(
        `insert into public.places (slug, country, name_en, municipality, reference_point, land_area_km2, source_id)
         values ('snp-nameless', 'BE', 'Nameless', 'Nameless', 'SRID=4326;POINT(4 51)', 1, $1)`,
        [FIXTURE_SOURCE],
      ),
    ).rejects.toThrow(/places_official_name/)
    await expect(
      db.asAdmin(
        `insert into public.places (slug, country, name_en, official_names, municipality, reference_point,
                                    land_area_km2, source_id)
         values ('snp-bad-names', 'BE', 'Bad', '{"nl": ""}', 'Bad', 'SRID=4326;POINT(4 51)', 1, $1)`,
        [FIXTURE_SOURCE],
      ),
    ).rejects.toThrow(/places_official_names_shape/)
  })

  it("stores each postal code as its country's rule reads it, and refuses any other (owner §6)", async () => {
    const codes = (slug: string, list: string[]) =>
      db.asAdmin("update public.places set postal_codes = $2 where slug = $1", [slug, list])
    await codes("snp-hasselt", ["3500"]) // BE: four digits
    await codes("snp-maastricht", ["6211"]) // NL: the four digits of 6211 AB
    await codes("snp-portland-oregon-us", ["97201", "97204"]) // a five-digit country
    for (const [slug, bad] of [
      ["snp-hasselt", "35000"],
      ["snp-hasselt", "350"],
      ["snp-maastricht", "6211AB"],
      ["snp-maastricht", "621"],
      ["snp-portland-oregon-us", "9720"],
    ] as const)
      await expect(codes(slug, [bad]), `${slug} ${bad}`).rejects.toThrow(/does not fit/)
    await expect(codes("snp-hasselt", ["3500 ab"])).rejects.toThrow(/places_postal_codes_format/)
    await withPlacesAdded(
      `insert into public.places (slug, country, name_en, name_fr, postal_codes, municipality, reference_point,
                                  land_area_km2, source_id)
       values ('snp-extra-lu', 'LU', 'Snpluxville', 'Snpluxville', '{1009}', 'Snpluxville',
               'SRID=4326;POINT(6.1 49.6)', 1, $1)`,
      [FIXTURE_SOURCE],
      async () => {
        await expect(codes("snp-extra-lu", ["L-1009"])).rejects.toThrow(/does not fit Luxembourg/)
      },
    )
    await codes("snp-hasselt", [])
    await codes("snp-maastricht", [])
    await codes("snp-portland-oregon-us", ["97201"])
  })
})

describe("stable URLs across source updates (ADR-0012 §5)", () => {
  it("a reload that renames a place, matched by its source id, keeps its slug and its page", async () => {
    const upsert = (name: string) =>
      db.asAdmin(
        `insert into public.places (slug, country, region, name_en, official_names, source_ref, municipality,
                                    reference_point, land_area_km2, source_id)
         values ('snp-reload-new-slug', 'BE', 'Flemish Region', $1, jsonb_build_object('nl', $1::text), '2797656', $1,
                 'SRID=4326;POINT(4 51)', 10, $2)
         on conflict (source_id, source_ref) do update
           set name_en = excluded.name_en, official_names = excluded.official_names,
               municipality = excluded.municipality`,
        [name, FIXTURE_SOURCE],
      )
    await upsert("Snpoldname")
    await db.asAdmin(
      "update public.places set slug = 'snp-reload' where source_ref = '2797656' and source_id = $1",
      [FIXTURE_SOURCE],
    )
    await upsert("Snpnewname")
    const rows = await db.asAdmin<{ slug: string; name_en: string }>(
      "select slug, name_en from public.places where source_ref = '2797656'",
    )
    expect(rows).toEqual([{ slug: "snp-reload", name_en: "Snpnewname" }])
    expect(await read((places) => resolvePlace("Snpnewname", places))).toEqual({
      place: "snp-reload",
      suggestions: [],
    })
    expect(await read((places) => resolvePlace("Snpoldname", places))).toEqual({ suggestions: [] })
    expect(await findPlacePage("be", "snp-reload")).toMatchObject({
      slug: "snp-reload",
      canonical: true,
    })
    await expect(
      db.asAdmin(
        `insert into public.places (slug, country, name_en, name_nl, source_ref, municipality, reference_point,
                                    land_area_km2, source_id)
         values ('snp-reload-twin', 'BE', 'Twin', 'Twin', '2797656', 'Twin', 'SRID=4326;POINT(4 51)', 1, $1)`,
        [FIXTURE_SOURCE],
      ),
    ).rejects.toThrow(/places_source_ref_key/)
  })
})

describe("place pages say where the place is", () => {
  it("names the region and the country, and a same-named place's title names its region", async () => {
    expect(await findPlacePage("us", "snp-paris-texas-us")).toMatchObject({
      name: "Paris, Texas, United States",
      where: "Texas, United States",
    })
    expect(await findPlacePage("fr", "snp-paris")).toMatchObject({
      name: "Paris, Île-de-France, France",
    })
    expect(await findPlacePage("be", "ghent")).toMatchObject({
      name: "Ghent", // one place has the name: the title as before
      where: "Flemish Region, Belgium",
    })
  })
})

describe("the suggestion API takes the search's country (ticket 19, ADR-0012 §6)", () => {
  const places = async (query: string) => {
    const response = await suggest(new NextRequest(`http://localhost/api/search/suggest?${query}`))
    expect(response.status).toBe(200)
    const body = (await response.json()) as { suggestions: { kind: string; label: string }[] }
    return body.suggestions.filter((s) => s.kind === "place").map((s) => s.label)
  }
  it("a bare postal code on a view of Belgium, or beside Ghent, suggests Brussels; alone, the most populous first", async () => {
    const brussels = "Brussels, Brussels-Capital Region, Belgium"
    expect(await places(`q=1000&bbox=${BELGIUM.join(",")}`)).toEqual([brussels])
    expect(await places("q=1000&place=ghent")).toEqual([brussels])
    expect(await places("q=1000")).toEqual(["Sofia, Sofia City, Bulgaria", brussels])
  })
})

describe("region filters by country (FR-007, ADR-0012 §6)", () => {
  it("a region name used in two countries gives two filter values; Belgian ids stay", async () => {
    const regions = (await getFacetOptions()).region
    expect(regions.filter((r) => r.name === "Limburg")).toEqual([
      { id: "limburg", label: "Limburg, Belgium", country: "BE", name: "Limburg" },
      { id: "limburg-nl", label: "Limburg, Netherlands", country: "NL", name: "Limburg" },
    ])
    expect(regions.find((r) => r.id === "flemish-region")).toMatchObject({ country: "BE" })
  })

  it("each filter value finds only its own country's shops", async () => {
    const facets = await getFacetOptions()
    const shopsIn = async (region: string) =>
      (
        await db.asPublic<{ id: string }>(
          "select id from public.search_shops(place_slug => null, regions => $1)",
          [searchFor({ region: [region] }, facets).regions],
        )
      ).map((r) => r.id)
    const [be, nl] = shops
    expect(await shopsIn("limburg")).toEqual([be])
    expect(await shopsIn("limburg-nl")).toEqual([nl])
  })

  it("reads the regions by index, one probe per region, never every place", async () => {
    const client = await db.pools.admin.connect()
    const notices: string[] = []
    const listen = (n: { message?: string }) => notices.push(n.message ?? "")
    client.on("notice", listen)
    try {
      await client.query("begin")
      for (const set of [
        "load 'auto_explain'",
        "set local auto_explain.log_min_duration = 0",
        "set local auto_explain.log_level = notice",
        "set local auto_explain.log_nested_statements = on",
        // A handful of places: without this any table that small is read whole (as in place-lookup.test.ts).
        "set local enable_seqscan = off",
        "set local role atlas_public",
      ])
        await client.query(set)
      await client.query("select * from public.place_regions()")
      await client.query("rollback")
    } finally {
      client.off("notice", listen)
      client.release()
    }
    const plan = notices.find((n) => n.includes("with recursive")) ?? ""
    expect(plan).toMatch(/Index Only Scan using places_country_region/)
    expect(plan).not.toMatch(/Seq Scan on places/)
  })
})
