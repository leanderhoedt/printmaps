import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { withPlaces } from "../../lib/gazetteer"
import { findPlacePage } from "../../lib/place-pages"
import { exactPlaces, findPlace, normalize, resolvePlace } from "../../lib/places"
import { testDb } from "../support/db"
import { PLACE_KEYS } from "../support/place-keys"

// Geo-expansion ticket 02 (ADR-0012 §5, D-084 §5; FR-054.2, FR-039): places resolve in the database (migration 0050's
// place_key, place_names and lookup_places), by index, with today's rules, on the fixture gazetteer plus labelled
// `tap-` places this file adds and deletes: two places named Bergen (the Dutch name of Mons, and a Dutch municipality),
// Sint-Niklaas, and names in Polish, Greek and Cyrillic letters.
const db = testDb()
const FIXTURE_SOURCE = "b0000000-0000-4000-8000-000000000002"

const TAP_PLACES = [
  [
    "tap-mons",
    "BE",
    "Mons",
    { name_fr: "Mons", aliases: ["Bergen"], postal_codes: ["7000", "1861"] },
  ],
  ["tap-bergen-nh", "NL", "Bergen", { name_nl: "Bergen", postal_codes: ["1861"] }],
  ["tap-sint-niklaas", "BE", "Sint-Niklaas", { name_nl: "Sint-Niklaas", postal_codes: ["9100"] }],
  ["tap-lodz", "BE", "Łódź", { name_nl: "Łódź" }],
  ["tap-thessaloniki", "BE", "Thessaloniki", { name_nl: "Θεσσαλονίκη" }],
  ["tap-yoshkar-ola", "BE", "Yoshkar-Ola", { name_nl: "Йошкар-Ола", aliases: ["Пловдив"] }],
] as const

const TAP_SLUGS = TAP_PLACES.map(([slug]) => slug)

beforeAll(async () => {
  await db.asAdmin("delete from public.places where slug = any($1)", [TAP_SLUGS])
  for (const [slug, country, name_en, names] of TAP_PLACES)
    await db.asAdmin(
      `insert into public.places (slug, country, name_en, name_nl, name_fr, aliases, postal_codes, municipality,
                                  reference_point, land_area_km2, source_id)
       values ($1, $2, $3, $4, $5, $6, $7, $3, 'SRID=4326;POINT(4 51)', 10, $8)`,
      [
        slug,
        country,
        name_en,
        "name_nl" in names ? names.name_nl : null,
        "name_fr" in names ? names.name_fr : null,
        "aliases" in names ? names.aliases : [],
        "postal_codes" in names ? names.postal_codes : [],
        FIXTURE_SOURCE,
      ],
    )
})
afterAll(async () => {
  await db.asAdmin("delete from public.places where slug = any($1)", [TAP_SLUGS])
  await db.end()
})

/** Reads every input as the server does: one lookup of what `read` asks, as the public role. */
const read = <T>(fn: Parameters<typeof withPlaces<T>>[1]) =>
  withPlaces(db.pools.public, fn).then((r) => r.value)

describe("a place name as a search key", () => {
  it("folds in the database exactly as normalize does (the shared table)", async () => {
    const rows = await db.asAdmin<{ name: string; key: string }>(
      "select name, public.place_key(name) as key from unnest($1::text[]) with ordinality as t(name, n) order by n",
      [PLACE_KEYS.map(([name]) => name)],
    )
    expect(rows.map((r) => [r.name, r.key])).toEqual(PLACE_KEYS)
    for (const [name, key] of PLACE_KEYS) expect(normalize(name), name).toBe(key)
  })

  it("folds every assigned code point as normalize does, between two letters", async () => {
    // Every code point the database's Unicode version assigns (surrogates aside), as hex so nothing is re-encoded.
    const { rows } = await db.pools.admin.query<{ c: number; key: string }>(
      `select c, encode(convert_to(public.place_key('a' || chr(c) || 'Z'), 'UTF8'), 'hex') as key
       from generate_series(1, 1114111) c where (c < 55296 or c > 57343) and unicode_assigned(chr(c))`,
    )
    expect(rows.length).toBeGreaterThan(290_000)
    const differ = rows.filter(
      ({ c, key }) =>
        Buffer.from(key, "hex").toString("utf8") !== normalize(`a${String.fromCodePoint(c)}Z`),
    )
    expect(differ.map(({ c }) => c.toString(16))).toEqual([])
  })
})

describe("place resolution in the database (FR-054.2, today's rules)", () => {
  it("resolves names, official names, exonyms and postal codes to one place", async () => {
    const cases = [
      [["Gent", "Gand", "Ghent", "GHENT", "9000"], "ghent"],
      [["Bruxelles", "Brussel", "Brussels", "1000"], "brussels"],
      [["Antwerpen", "Anvers", "2018"], "antwerp"],
      [["Liège", "Liege", "Luik", "Lüttich", "4000"], "liege"],
      [["Rotterdam", "3011 AB", "3011ab"], "rotterdam"],
      [["sint niklaas", "Sint-Niklaas", "SINT NIKLAAS"], "tap-sint-niklaas"],
    ] as const
    const found = await read((places) =>
      cases.map(([inputs]) => inputs.map((input) => resolvePlace(input, places))),
    )
    cases.forEach(([inputs, slug], i) =>
      inputs.forEach((input, j) =>
        expect(found[i]![j], input).toEqual({ place: slug, suggestions: [] }),
      ),
    )
  })

  it("never picks one of several places: a shared name or postal code only suggests, by slug", async () => {
    const [bergen, code] = await read((places) => [
      resolvePlace("Bergen", places),
      resolvePlace("1861", places),
    ])
    expect(bergen).toEqual({ suggestions: ["tap-bergen-nh", "tap-mons"] })
    expect(code).toEqual({ suggestions: ["tap-bergen-nh", "tap-mons"] })
  })

  it("suggests places by the start of a name, never matches on a prefix, and knows nothing else", async () => {
    const [bru, sint, one, postal, unknown, empty] = await read((places) =>
      ["Bru", "sint", "x", "9999", "Mechelen", ""].map((input) => resolvePlace(input, places)),
    )
    expect(bru).toEqual({ suggestions: ["brussels"] })
    expect(sint).toEqual({ suggestions: ["tap-sint-niklaas"] })
    for (const none of [one, postal, unknown, empty]) expect(none).toEqual({ suggestions: [] })
  })

  it("takes a slug as itself (findPlace, exactPlaces), and keeps the place's English name", async () => {
    const [found, exact, gand, place] = await read((places) => [
      findPlace("tap-bergen-nh", places),
      exactPlaces("tap-bergen-nh", places),
      exactPlaces("Gand", places),
      places.place("ghent"),
    ])
    expect(found).toEqual({ place: "tap-bergen-nh", suggestions: [] })
    expect(exact).toEqual(["tap-bergen-nh"])
    expect(gand).toEqual(["ghent"])
    expect(place).toMatchObject({ slug: "ghent", country: "BE", name_en: "Ghent" })
  })

  it("resolves Unicode names with or without their marks, in Latin, Greek and Cyrillic letters", async () => {
    const cases = [
      [["Łódź", "łodz", "ŁODZ"], "tap-lodz"],
      [["Θεσσαλονίκη", "Θεσσαλονικη", "ΘΕΣΣΑΛΟΝΊΚΗ"], "tap-thessaloniki"],
      [["Йошкар-Ола", "Иошкар Ола", "йошкар-ола"], "tap-yoshkar-ola"],
      [["Пловдив", "ПЛОВДИВ"], "tap-yoshkar-ola"],
      [["Liège", "LIÈGE", "liege"], "liege"],
    ] as const
    const found = await read((places) =>
      cases.map(([inputs]) => inputs.map((input) => resolvePlace(input, places).place)),
    )
    cases.forEach(([inputs, slug], i) =>
      inputs.forEach((input, j) => expect(found[i]![j], input).toBe(slug)),
    )
    // A letter is not a mark: L is not Ł.
    expect(await read((places) => resolvePlace("Lodz", places))).toEqual({ suggestions: [] })
  })
})

describe("the cap of 20 places per kind", () => {
  it("keeps a name of 21 places ambiguous: 20 suggestions, never one place", async () => {
    const many = Array.from({ length: 21 }, (_, i) => `tap-many-${String(i).padStart(2, "0")}`)
    try {
      await db.asAdmin(
        `insert into public.places (slug, country, name_en, name_nl, municipality, reference_point, land_area_km2,
                                    source_id)
         select s, 'BE', 'Tapmany', 'Tapmany', 'Tapmany', 'SRID=4326;POINT(4 51)', 1, $2 from unnest($1::text[]) s`,
        [many, FIXTURE_SOURCE],
      )
      const found = await read((places) => resolvePlace("Tapmany", places))
      expect(found).toEqual({ suggestions: many.slice(0, 20) })
    } finally {
      await db.asAdmin("delete from public.places where slug = any($1)", [many])
    }
  })
})

describe("two characters, as Postgres counts them", () => {
  it("takes no start of a name from one letter outside the Basic Multilingual Plane, and does from two", async () => {
    try {
      await db.asAdmin(
        `insert into public.places (slug, country, name_en, name_nl, municipality, reference_point, land_area_km2,
                                    source_id)
         values ('tap-astral', 'BE', '𝔸𝔹tap', '𝔸𝔹tap', '𝔸𝔹tap', 'SRID=4326;POINT(4 51)', 1, $1)`,
        [FIXTURE_SOURCE],
      )
      const [one, two] = await read((places) => [
        resolvePlace("𝔸", places),
        resolvePlace("𝔸𝔹", places),
      ])
      expect("𝔸".length).toBe(2) // two UTF-16 units, one character
      expect(one).toEqual({ suggestions: [] })
      expect(two).toEqual({ suggestions: ["tap-astral"] })
    } finally {
      await db.asAdmin("delete from public.places where slug = 'tap-astral'")
    }
  })
})

describe("the name index follows the gazetteer", () => {
  it("finds a new alias or a new name at once, and forgets a deleted place", async () => {
    const resolve = (input: string) => read((places) => resolvePlace(input, places))
    await db.asAdmin(
      "update public.places set aliases = aliases || '{Tapsintniklaasje}' where slug = 'tap-sint-niklaas'",
    )
    expect(await resolve("Tapsintniklaasje")).toEqual({
      place: "tap-sint-niklaas",
      suggestions: [],
    })
    await db.asAdmin(
      "update public.places set name_en = 'Tapbergen', name_nl = 'Tapbergen' where slug = 'tap-bergen-nh'",
    )
    expect(await resolve("Tapbergen")).toEqual({ place: "tap-bergen-nh", suggestions: [] })
    // Bergen is now only Mons's alias.
    expect(await resolve("Bergen")).toEqual({ place: "tap-mons", suggestions: [] })
    await db.asAdmin(
      "update public.places set name_en = 'Bergen', name_nl = 'Bergen' where slug = 'tap-bergen-nh'",
    )
    await db.asAdmin("update public.places set aliases = '{}' where slug = 'tap-sint-niklaas'")
    expect(await resolve("Bergen")).toEqual({ suggestions: ["tap-bergen-nh", "tap-mons"] })
    await db.asAdmin(
      `insert into public.places (slug, country, name_en, name_nl, municipality, reference_point, land_area_km2,
                                  source_id)
       values ('tap-gone', 'BE', 'Tapgone', 'Tapgone', 'Tapgone', 'SRID=4326;POINT(4 51)', 1, $1)`,
      [FIXTURE_SOURCE],
    )
    expect(await resolve("Tapgone")).toEqual({ place: "tap-gone", suggestions: [] })
    await db.asAdmin("delete from public.places where slug = 'tap-gone'")
    expect(await resolve("Tapgone")).toEqual({ suggestions: [] })
    expect(await db.asAdmin("select 1 from public.place_names where key = 'tapgone'")).toEqual([])
  })
})

describe("place pages read one place (FR-039)", () => {
  it("finds a place by its slug, or by its one name in that country", async () => {
    expect(await findPlacePage("be", "ghent")).toEqual({
      slug: "ghent",
      country: "be",
      name: "Ghent",
      where: "Flemish Region, Belgium", // ticket 03
      canonical: true,
    })
    expect(await findPlacePage("be", "gent")).toMatchObject({ slug: "ghent", canonical: false })
    expect(await findPlacePage("BE", "ghent")).toMatchObject({ slug: "ghent", canonical: false })
    expect(await findPlacePage("be", "li%C3%A8ge")).toMatchObject({
      slug: "liege",
      canonical: false,
    })
    // Bergen is Mons in Belgium (one place there), and no page anywhere else; a slug of another country is no page.
    expect(await findPlacePage("be", "bergen")).toMatchObject({
      slug: "tap-mons",
      canonical: false,
    })
    expect(await findPlacePage("nl", "ghent")).toBeNull()
    // A postal code or a prefix is not a place's name.
    expect(await findPlacePage("be", "9000")).toBeNull()
    expect(await findPlacePage("be", "gh")).toBeNull()
  })
})

describe("the lookup is indexed (EXPLAIN of the function's own statement)", () => {
  /** The plans of lookup_places' statement for one call as atlas_public, as auto_explain reports them. */
  const plans = async (sql: string, values: unknown[], generic: boolean) => {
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
        "set local auto_explain.log_format = json",
        // A handful of fixture places: without this, any table that small is read whole. Off, a plan still reads
        // one sequentially only when no index can answer, which is what this test is for.
        "set local enable_seqscan = off",
        `set local plan_cache_mode = ${generic ? "force_generic_plan" : "force_custom_plan"}`,
        "set local role atlas_public",
      ])
        await client.query(set)
      await client.query(sql, values)
      await client.query("rollback")
    } finally {
      client.off("notice", listen)
      client.release()
    }
    return notices
      .map((n) => JSON.parse(n.slice(n.indexOf("{"))) as { "Query Text": string; Plan: Node })
      .filter((p) => p["Query Text"].includes("with country_names as"))
      .map((p) => p.Plan)
  }
  type Node = {
    "Node Type": string
    "Relation Name"?: string
    "Index Name"?: string
    Plans?: Node[]
  }
  const nodes = (n: Node): Node[] => [n, ...(n.Plans ?? []).flatMap(nodes)]

  // [case, exact-only inputs, inputs with the start of a name, country]
  const cells = Array.from({ length: 5000 }, (_, i) => `Place ${i}`)
  for (const [what, exact, prefix, country] of [
    ["a name", [], ["Gent"], null],
    ["an alias", [], ["Gand"], null],
    ["a prefix", [], ["Bru"], null],
    ["a postal code", [], ["9000"], null],
    ["a slug", [], ["ghent"], null],
    ["a search's phrases", ["screen", "screen printing", "Gent"], ["screen printing Gent"], null],
    ["a nomination's place", [], ["Sint-Niklaas"], null],
    ["an import's 5,000 cells", cells, [], null],
    ["an import's unknown cells", [], cells.slice(0, 500), null],
    ["a place page", ["gent", "gent"], [], "BE"],
  ] as const)
    for (const generic of [false, true])
      it(`${what}: every table by an index (${generic ? "generic" : "custom"} plan)`, async () => {
        const [plan] = await plans(
          "select * from public.lookup_places($1, $2, $3)",
          [exact, prefix, country],
          generic,
        )
        expect(plan).toBeDefined()
        const scans = nodes(plan!)
        // The places and their names, never read whole. Ticket 03 allows one table to be: `countries`, a reference
        // table of one row per country (about 120 in the whole scope, ADR-0012 §1), which the lookup reads whole by
        // design, twice per call (each postal rule once, and the country names as one map); an index could only add
        // reads to a table of a few pages.
        expect(
          scans
            .filter((n) => n["Node Type"] === "Seq Scan")
            .map((n) => n["Relation Name"])
            .filter((r) => r !== "countries"),
        ).toEqual([])
        const indexes = scans.flatMap((n) => n["Index Name"] ?? [])
        for (const index of ["places_slug_key", "places_postal_codes", "place_names_pkey"])
          expect(indexes, index).toContain(index)
      })
})

describe("grants", () => {
  it("lets the public role run the lookup as itself and read place names, and write none", async () => {
    const rows = await db.asPublic("select slug from public.lookup_places(array['Gent'])")
    expect(rows).toEqual([{ slug: "ghent" }])
    expect(await db.asPublic("select slug from public.place_names where key = 'gand'")).toEqual([
      { slug: "ghent" },
    ])
    await expect(db.asPublic("delete from public.place_names where key = 'gand'")).rejects.toThrow(
      /permission denied/,
    )
    const [{ security }] = await db.asAdmin<{ security: boolean }>(
      "select prosecdef as security from pg_proc where oid = 'public.lookup_places(text[], text[], text, text)'::regprocedure",
    )
    expect(security).toBe(false) // ADR-0007 §1: a public read runs as the reader
  })
})
