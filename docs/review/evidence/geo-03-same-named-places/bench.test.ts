// Geo-expansion ticket 03 (D-084 §5, §15): the 250,000-place benchmark again, with same-named places, population
// order, postal rules per country, the search's country and the region filter's read. Creates the scratch database
// `atlas_bench_geo03` on the local Docker stack (all migrations, the labelled fixtures, then generate.sql), runs the
// app's own place reads against it as atlas_public, and writes results.json and plans.txt next to this file. Ticket 02's
// cases are kept, so the two reports compare (docs/review/evidence/geo-02-place-lookup).
// Run: `pnpm exec vitest run --config docs/review/evidence/geo-03-same-named-places/vitest.config.mts`.
// Local only: the URL below is compose.yaml's local superuser on 127.0.0.1; no .env file is read, nothing is hosted.
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import pg from "pg"
import { afterAll, expect, it } from "vitest"

import { migrate } from "../../../../scripts/db.ts"
import { staffAccount } from "../../../../tests/support/staff-session.ts"

const HERE = "docs/review/evidence/geo-03-same-named-places"
const SERVER = "postgres://postgres:postgres@127.0.0.1:55432"
const DATABASE = "atlas_bench_geo03"
const ADMIN = `${SERVER}/${DATABASE}`
const as = (role: string) => `${ADMIN}?options=${encodeURIComponent(`-c role=${role}`)}`
// The app's public pool (lib/db/pool.ts) reads this; set before the modules below load.
process.env.DATABASE_URL_PUBLIC = as("atlas_public")

const { withPlaces } = await import("@/lib/gazetteer")
const { placeLabel, resolvePlace } = await import("@/lib/places")
const { NO_FACETS, parseQuery } = await import("@/lib/discovery/query")
const { parseApiQuery } = await import("@/lib/discovery/api-query")
const { suggestNames } = await import("@/lib/discovery/suggest")
const { findPlacePage } = await import("@/lib/place-pages")
const { previewImport, readPlacedRows } = await import("@/lib/imports/preview")
const { autoMapping, parseCsv } = await import("@/lib/imports/rows")
const { endPools } = await import("@/lib/db/pool")

type Stats = { n: number; p50: number; p95: number; max: number; mean: number }
const stats = (ms: number[]): Stats => {
  const s = [...ms].sort((a, b) => a - b)
  const at = (q: number) => s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]!
  const r = (v: number) => Math.round(v * 1000) / 1000
  return {
    n: s.length,
    p50: r(at(0.5)),
    p95: r(at(0.95)),
    max: r(s.at(-1)!),
    mean: r(s.reduce((a, b) => a + b, 0) / s.length),
  }
}
const timed = async (inputs: string[], run: (input: string) => Promise<unknown>) => {
  for (const input of inputs.slice(0, 20)) await run(input) // warm the connection and the caches
  const ms: number[] = []
  for (const input of inputs) {
    const started = performance.now()
    await run(input)
    ms.push(performance.now() - started)
  }
  return stats(ms)
}

const results: Record<string, unknown> = { ranAt: new Date().toISOString(), node: process.version }
const admin = new pg.Pool({ connectionString: ADMIN, max: 2 })
const pub = new pg.Pool({ connectionString: as("atlas_public"), max: 1 })
afterAll(async () => {
  writeFileSync(join(HERE, "results.json"), JSON.stringify(results, null, 2) + "\n")
  await Promise.all([admin.end(), pub.end(), endPools()])
})

it("builds the scratch database with 250,000 synthetic places", async () => {
  expect(new URL(ADMIN).hostname).toBe("127.0.0.1")
  const server = new pg.Client({ connectionString: `${SERVER}/postgres` })
  await server.connect()
  await server.query(`drop database if exists ${DATABASE} with (force)`)
  await server.query(`create database ${DATABASE}`)
  await server.end()
  await migrate(ADMIN)
  await admin.query(`begin; select set_config('app.actor', 'geo-03 benchmark', true);
                     update public.countries set publication = 'test'; commit;`)
  await admin.query(`begin; ${readFileSync("db/seed.sql", "utf8")}; commit;`)
  const started = performance.now()
  await admin.query(`begin; ${readFileSync(join(HERE, "generate.sql"), "utf8")}; commit;`)
  results.loadSeconds = Math.round((performance.now() - started) / 100) / 10
  const [{ version }] = (await admin.query("select version()")).rows
  results.postgres = version
  const counts = (
    await admin.query(`select (select count(*)::int from public.places) as places,
                              (select count(*)::int from public.place_names) as place_names,
                              (select count(*)::int from public.countries) as countries,
                              (select count(distinct key)::int from public.place_names) as distinct_keys,
                              (select count(distinct u)::int from public.places, unnest(postal_codes) u) as postal_codes`)
  ).rows[0]
  results.counts = counts
  expect(counts.places).toBeGreaterThanOrEqual(250_000)
})

it("measures the database, the tables and each index", async () => {
  await admin.query("vacuum analyze public.places")
  await admin.query("vacuum analyze public.place_names")
  const { rows } = await admin.query(`
    select pg_database_size(current_database())::bigint as database,
           pg_total_relation_size('public.places')::bigint as places_total,
           pg_relation_size('public.places')::bigint as places_heap,
           pg_indexes_size('public.places')::bigint as places_indexes,
           pg_total_relation_size('public.place_names')::bigint as place_names_total,
           pg_relation_size('public.place_names')::bigint as place_names_heap,
           pg_indexes_size('public.place_names')::bigint as place_names_indexes`)
  const indexes = await admin.query(`
    select indexrelid::regclass::text as index, pg_relation_size(indexrelid)::bigint as bytes
    from pg_index where indrelid in ('public.places'::regclass, 'public.place_names'::regclass) order by 1`)
  results.sizes = {
    ...Object.fromEntries(Object.entries(rows[0]).map(([k, v]) => [k, Number(v)])),
    indexes: Object.fromEntries(indexes.rows.map((r) => [r.index, Number(r.bytes)])),
  }
})

/** Deterministic samples of real rows of the synthetic gazetteer. */
const sample = async (sql: string, n: number) =>
  (await admin.query<{ v: string; country?: string }>(`${sql} limit ${n}`)).rows

it("times each place read, as the app runs it (one client, warm)", async () => {
  const names = (await sample("select name_en as v from public.places order by md5(slug)", 2000)).map((r) => r.v)
  const aliases = (
    await sample("select aliases[1] as v from public.places where cardinality(aliases) > 0 order by md5(slug)", 2000)
  ).map((r) => r.v)
  const prefix = (k: number) => names.map((n) => n.slice(0, k))
  const postal = (
    await sample("select postal_codes[1] as v from public.places order by md5(slug || 'p')", 2000)
  ).map((r) => r.v)
  const pages = await sample(
    `select lower(p.country) as country, lower(n.key) as v from public.places p
     join public.place_names n on n.place_id = p.id order by md5(p.slug || n.key)`,
    2000,
  )
  const slugs = (await sample("select slug as v from public.places order by md5(slug || 's')", 2000)).map((r) => r.v)
  const resolve = (input: string) => withPlaces(pub, (places) => resolvePlace(input, places))
  let lookups = 0
  const counted: pg.Pool = Object.create(pub, {
    query: { value: (...args: Parameters<pg.Pool["query"]>) => (lookups++, pub.query(...args)) },
  })
  const explore = (q: string) => withPlaces(counted, (places) => parseQuery({ q }, places, NO_FACETS))
  const api = (q: string) =>
    withPlaces(counted, (places) => parseApiQuery(new URLSearchParams({ q }), places, NO_FACETS))
  const queries = names.slice(0, 500).map((n, i) => (i % 2 ? `${n} print` : `copy shop ${n}`))
  // An anonymous query of twelve words that name no place: every phrase of up to four words is read exactly, and only
  // the whole text by the start of a name (geo-02 review: no range scan per phrase).
  const long = names
    .slice(500, 700)
    .map((_, i) => Array.from({ length: 12 }, (_, k) => `word${(i * 12 + k) % 997}`).join(" "))
  const perParse = async (run: (q: string) => Promise<unknown>, inputs: string[]) => {
    lookups = 0
    const s = await timed(inputs, run)
    return { ...s, lookupsPerParse: Math.round((lookups / (inputs.length + 20)) * 100) / 100 }
  }
  results.single = {
    name: await timed(names, resolve),
    alias: await timed(aliases, resolve),
    prefix2: await timed(prefix(2), resolve),
    prefix3: await timed(prefix(3), resolve),
    prefix4: await timed(prefix(4), resolve),
    postal: await timed(postal, resolve),
    slug: await timed(slugs, (s) => withPlaces(pub, (places) => places.answer(s))),
    suggest: await timed(prefix(3), (t) => withPlaces(pub, (places) => suggestNames(t, places, NO_FACETS))),
    nomination: await timed(names.slice(0, 1000), (input) =>
      withPlaces(pub, (places) => {
        const found = resolvePlace(input, places)
        return found.place ? places.place(found.place) : found.suggestions.map((s) => places.place(s))
      }),
    ),
    placePage: await timed(
      pages.map((p) => `${p.country}/${encodeURIComponent(p.v.replaceAll(" ", "-"))}`),
      (path) => {
        const [country, city] = path.split("/") as [string, string]
        return findPlacePage(country, city)
      },
    ),
    exploreText: await perParse(explore, queries),
    exploreLongText: await perParse(explore, long),
    apiTextNamesPlace: await perParse(api, names.slice(0, 500)),
  }
})

it("times same-named places: suggestions in population order, labelled, never one place (ticket 03)", async () => {
  const counts = (
    await admin.query<{ name: string; places: number }>(
      `select name_en as name, count(*)::int as places from public.places
       where name_en in ('Paris', 'Portland', 'Springfield') group by 1 order by 1`,
    )
  ).rows
  const shared = (
    await sample(
      `select name_en as v from public.places group by name_en having count(*) between 10 and 40
       order by md5(name_en)`,
      1000,
    )
  ).map((r) => r.v)
  const same = Array.from({ length: 1000 }, (_, i) => ["Paris", "Portland", "Springfield"][i % 3]!)
  const labelled = (input: string) =>
    withPlaces(pub, (places) => {
      const found = resolvePlace(input, places)
      return {
        found,
        labels: found.suggestions.slice(0, 5).map((s) => placeLabel(places.place(s)!)),
      }
    })
  const one = await labelled("Springfield")
  const populations = (
    await admin.query<{ slug: string; population: number }>(
      "select slug, population::float8 as population from public.places where slug = any($1)",
      [one.value.found.suggestions],
    )
  ).rows
  const order = one.value.found.suggestions.map(
    (s) => populations.find((p) => p.slug === s)!.population,
  )
  expect(one.value.found.place).toBeUndefined()
  expect(order).toEqual([...order].sort((a, b) => b - a))
  results.sameNamed = {
    places: counts,
    springfield: { suggestions: one.value.found.suggestions.length, first5: one.value.labels },
    parisPortlandSpringfield: await timed(same, labelled),
    sharedNames: await timed(shared, labelled),
    suggestTwoAndThreeLetters: await timed(
      Array.from({ length: 1000 }, (_, i) => ["Pa", "Po", "Sp", "Par", "Por", "Spr"][i % 6]!),
      (t) => withPlaces(pub, (places) => suggestNames(t, places, NO_FACETS)),
    ),
  }
})

it("times postal codes by each country's rule, with and without the search's country (ticket 03)", async () => {
  const codes = async (rule: string) =>
    (
      await sample(
        `select p.postal_codes[1] as v from public.places p join public.countries c on c.code = p.country
         where c.postal_pattern = '${rule}' and cardinality(p.postal_codes) > 0 order by md5(p.slug || 'z')`,
        1000,
      )
    ).map((r) => r.v)
  const four = await codes("^[0-9]{4}$")
  const five = await codes("^[0-9]{5}$")
  const letters = (await codes("^([0-9]{4})([A-Z]{2})$")).map(
    (c, i) => `${c} ${["AB", "CD", "XY"][i % 3]}`,
  )
  type Box = [number, number, number, number]
  const resolve = (view?: Box) => (input: string) =>
    withPlaces(pub, (places) => {
      if (view) places.view?.(view)
      return resolvePlace(input, places)
    })
  const BELGIUM: Box = [4.2, 50.7, 4.5, 50.9]
  const shared = await withPlaces(pub, (places) => resolvePlace(four[0]!, places))
  results.postalRules = {
    fourDigits: await timed(four, resolve()),
    fiveDigits: await timed(five, resolve()),
    digitsAndLetters: await timed(letters, resolve()),
    fourDigitsWithAViewOfBelgium: await timed(four, resolve(BELGIUM)),
    oneCodeAcrossCountries: { code: four[0], suggestions: shared.value.suggestions.length },
    code1000OnAViewOfBelgium: (await resolve(BELGIUM)("1000")).value,
    code1000WithoutAView: { suggestions: (await resolve()("1000")).value.suggestions.length },
    // A postal code after (and before) a place, read in the place's country: two lookups when the code's 20 most
    // populous places leave that country out (a qualified "1000, BE" asks for its own).
    codeBesidePlace: await timed(
      Array.from({ length: 500 }, (_, i) => (i % 2 ? "Brussels 1000" : "1000 Brussels")),
      (q) => withPlaces(pub, (places) => parseQuery({ q }, places, NO_FACETS)),
    ),
  }
})

it("times qualified names: Springfield and Paris in a region or country, beyond the 20 most populous", async () => {
  const targets = (
    await admin.query<{ v: string }>(
      `select name_en || ', ' || region as v from public.places
       where name_en in ('Paris', 'Portland', 'Springfield') order by population nulls first, slug limit 200`,
    )
  ).rows.map((r) => r.v)
  const found = await withPlaces(pub, (places) => resolvePlace(targets[0]!, places))
  results.qualified = {
    leastPopulous: { input: targets[0], found: found.value },
    timing: await timed(targets, (t) => withPlaces(pub, (places) => resolvePlace(t, places))),
  }
})

it("validates a 5,000-row CSV import", async () => {
  const cells = (
    await sample(
      `select case when n % 10 < 6 then name_en when n % 10 < 8 then coalesce(aliases[1], name_de)
                   when n % 10 = 8 then postal_codes[1] else 'Unknown place ' || n end as v
       from (select *, row_number() over (order by md5(slug || 'csv')) as n from public.places) p order by n`,
      5000,
    )
  ).map((r) => r.v)
  const csv =
    "name,place,website\n" +
    cells.map((place, i) => `Bench shop ${i},"${place.replaceAll('"', '""')}",`).join("\n") +
    "\n"
  const bytes = new TextEncoder().encode(csv)
  const records = parseCsv(csv)!
  const mapping = autoMapping(records[0]!)
  const context = { publicDb: pub, terms: new Map<string, string>() }
  const places = await timed(Array.from({ length: 10 }, String), () => readPlacedRows(records, mapping, context))
  // The whole dry run as an editor runs it: the place lookup, then import_check and import_file_matches (atlas_app).
  const app = new pg.Pool({ connectionString: as("atlas_app"), max: 2 })
  const db = { asAdmin: async (sql: string, values: unknown[] = []) => (await admin.query(sql, values)).rows }
  const editor = await staffAccount(db as never, `geo03-bench-${Date.now()}`)
  const full = await timed(Array.from({ length: 3 }, String), () =>
    previewImport(app, editor, bytes, () => null, context),
  )
  const preview = await previewImport(app, editor, bytes, () => null, context)
  await app.end()
  const rows = preview && "rows" in preview ? preview.rows : []
  results.import = {
    rows: rows.length,
    placeFound: rows.filter((r) => !r.problems.some((p) => p.field === "place")).length,
    placeAmbiguous: rows.filter((r) => r.problems.some((p) => p.code === "place_ambiguous")).length,
    placeUnknown: rows.filter((r) => r.problems.some((p) => p.code === "place_unknown")).length,
    placeLookup: places,
    wholeDryRun: full,
  }
  expect(rows.length).toBe(5000)
})

it("times concurrent requests (20 and 50 clients, a mix of the reads above)", async () => {
  const names = (await sample("select name_en as v from public.places order by md5(slug || 'c')", 3000)).map((r) => r.v)
  const postal = (await sample("select postal_codes[1] as v from public.places order by md5(slug || 'cp')", 1000)).map(
    (r) => r.v,
  )
  const mix = (i: number) => {
    const n = names[i % names.length]!
    return [n, n.slice(0, 3), postal[i % postal.length]!, `${n} print`][i % 4]!
  }
  const out: Record<string, unknown> = {}
  for (const clients of [1, 20, 50]) {
    const pool = new pg.Pool({ connectionString: as("atlas_public"), max: clients })
    await Promise.all(Array.from({ length: clients }, () => pool.query("select 1")))
    const perClient = 200
    const ms: number[] = []
    const started = performance.now()
    await Promise.all(
      Array.from({ length: clients }, async (_, c) => {
        for (let k = 0; k < perClient; k++) {
          const i = c * perClient + k
          const t = performance.now()
          await withPlaces(pool, (places) => parseQuery({ q: mix(i) }, places, NO_FACETS))
          ms.push(performance.now() - t)
        }
      }),
    )
    const seconds = (performance.now() - started) / 1000
    out[`clients${clients}`] = { ...stats(ms), perSecond: Math.round(ms.length / seconds) }
    await pool.end()
  }
  results.concurrent = out
})

it("times the region filter's read: place_regions() (ticket 03) against ticket 02's distinct region", async () => {
  const before = "select distinct region from public.places where region is not null order by region"
  const after = "select country, region, country_name from public.place_regions()"
  const plan = async (sql: string) =>
    (await admin.query(`explain (analyze, buffers, costs off) ${sql}`)).rows.map(
      (r) => r["QUERY PLAN"],
    )
  // The function's own statement, as auto_explain reports it (a nested statement).
  const client = new pg.Client({ connectionString: ADMIN })
  await client.connect()
  const notices: string[] = []
  client.on("notice", (n) => notices.push(n.message ?? ""))
  for (const set of [
    "load 'auto_explain'",
    "set auto_explain.log_min_duration = 0",
    "set auto_explain.log_level = notice",
    "set auto_explain.log_nested_statements = on",
    "set auto_explain.log_analyze = on",
    "set auto_explain.log_buffers = on",
  ])
    await client.query(set)
  await client.query(after)
  await client.end()
  results.regionFacet = {
    before: {
      ...(await timed(Array.from({ length: 30 }, String), () => pub.query(before))),
      regions: (await pub.query(before)).rowCount,
      plan: await plan(before),
    },
    after: {
      ...(await timed(Array.from({ length: 200 }, String), () => pub.query(after))),
      pairs: (await pub.query(after)).rowCount,
      plan: (notices.find((n) => n.includes("with recursive")) ?? "").split("\n"),
    },
  }
})

it("records the plans (EXPLAIN ANALYZE, BUFFERS) of the lookup's statement for each case", async () => {
  const client = new pg.Client({ connectionString: ADMIN })
  await client.connect()
  const notices: string[] = []
  client.on("notice", (n) => notices.push(n.message ?? ""))
  for (const set of [
    "load 'auto_explain'",
    "set auto_explain.log_min_duration = 0",
    "set auto_explain.log_level = notice",
    "set auto_explain.log_nested_statements = on",
    "set auto_explain.log_analyze = on",
    "set auto_explain.log_buffers = on",
    "set role atlas_public",
  ])
    await client.query(set)
  const name = (await admin.query("select name_en as v from public.places order by md5(slug) limit 1")).rows[0].v
  const alias = (
    await admin.query("select aliases[1] as v from public.places where cardinality(aliases) > 0 order by md5(slug) limit 1")
  ).rows[0].v
  const csv = (await admin.query("select name_en as v from public.places order by md5(slug || 'csv') limit 5000")).rows.map(
    (r) => r.v,
  )
  // [case, exact-only inputs, inputs with the start of a name, country]
  const cases: [string, string[], string[], string | null][] = [
    ["name", [], [name], null],
    ["alias", [], [alias], null],
    ["prefix (2 letters)", [], [name.slice(0, 2)], null],
    ["prefix (4 letters)", [], [name.slice(0, 4)], null],
    ["postal code", [], ["1234"], null],
    ["postal code, five digits", [], ["12345"], null],
    ["postal code, digits and letters", [], ["1234 AB"], null],
    ["same name (Springfield, 120 places)", [], ["Springfield"], null],
    ["slug", [], ["place-1"], null],
    ["search phrases (exact only)", ["copy", "copy shop", `copy shop ${name}`, name], [], null],
    ["place page", [name.toLowerCase(), name.toLowerCase()], [], "XB"],
    ["import (5,000 cells, exact)", csv, [], null],
  ]
  const out: string[] = []
  for (const [what, exact, prefix, country] of cases) {
    const inputs = [...exact, ...prefix]
    notices.length = 0
    await client.query("select * from public.lookup_places($1, $2, $3)", [exact, prefix, country])
    await client.query("select * from public.lookup_places($1, $2, $3)", [exact, prefix, country]) // warm
    const plan = notices.filter((n) => n.includes("with country_names as")).at(-1) ?? "(no plan)"
    const shown = inputs.length > 3 ? `${inputs.length} inputs` : JSON.stringify(inputs)
    out.push(`=== ${what}: ${shown}${country ? `, country ${country}` : ""}\n${plan.replace(/Query Text:[\s\S]*?\n\n/, "").replace(/(Query Parameters: .{160}).*/, "$1…")}`)
  }
  // country_at (a view's centre in Brussels), as the app calls it: one coverage polygon here (BE), so the planner reads
  // the table; then with sequential reads off, to show the GiST index serves it once there are many polygons.
  for (const [what, seq] of [
    ["country_at, one polygon (as planned)", "on"],
    ["country_at, sequential reads off (the GiST index)", "off"],
  ] as const) {
    notices.length = 0
    await client.query(`set enable_seqscan = ${seq}`)
    await client.query("select public.country_at(4.35, 50.8)")
    await client.query("select public.country_at(4.35, 50.8)") // warm
    const plan = notices.filter((n) => n.includes("coverage_areas")).at(-1) ?? "(no plan)"
    out.push(`=== ${what}\n${plan.replace(/Query Text:[\s\S]*?\n\n/, "")}`)
  }
  await client.query("set enable_seqscan = on")
  await client.end()
  writeFileSync(join(HERE, "plans.txt"), out.join("\n\n") + "\n")
  expect(out.every((p) => !/Seq Scan on (places|place_names)/.test(p))).toBe(true)
  expect(out.at(-1)).toMatch(/coverage_areas_boundary/)
})
