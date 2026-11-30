// `pnpm data:guard` (ticket 06, FR-050, FR-049): outside demo mode the database holds no published demo shop, no place
// from the labelled fixture gazetteer and no fixture account (db/seed.sql); and (ticket 42) no position from an
// OpenStreetMap source while its credit is not shown; and no synthetic staging test data except on the host named with
// `--staging-test-on <host>` (STAGING-CONFIG §7); and (geo-expansion ticket 01, ADR-0012 §2) no country set to `test`
// and no shop on synthetic data (a demo shop, or one on a fixture or staging test place), draft or published, except
// locally or on the non-production host named with `--test-on <host>`. Run it against a database before any
// deployment (ticket 66). And (geo-expansion ticket 04, ADR-0012 §3) no place or polygon from a source without its
// licence and attribution. It reads with the service role and writes nothing.
import { readFileSync, realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"
import pg from "pg"

import { demoModeProblem, isDemoMode, isLocal, targetHost } from "../lib/demo-mode.ts"
import { FIXTURE_USE, LOADER_MARK } from "../lib/gazetteer-source.ts"
import { STAGING_TEST_SOURCE, STAGING_TEST_TERM_PREFIX } from "../lib/staging-test.ts"

export const FIXTURE_GAZETTEER_SOURCE = "b0000000-0000-4000-8000-000000000002"
export const FIXTURE_ACCOUNT_DOMAIN = "fixtures.example.test"

/**
 * Whether to check: only the labelled local demo (DEMO_MODE=true with a local site and database) may hold demo data.
 * DEMO_MODE alone, which every .env.local sets, never skips the check against another database.
 */
export const guardMode = (env: Record<string, string | undefined>): "skip" | "check" =>
  isDemoMode(env.DEMO_MODE) && !demoModeProblem(env) && isLocal(env.DATABASE_URL_ADMIN)
    ? "skip"
    : "check"

/** Each piece of demo data that must not be in a database outside demo mode. */
export async function demoDataProblems(db: pg.Pool | pg.Client): Promise<string[]> {
  const [shops, places, accounts] = await Promise.all([
    db.query<{ slug: string }>(
      "select slug from public.shops where is_demo and listing_status = 'published' order by slug",
    ),
    // The fixture gazetteer, and a labelled fixture extract the gazetteer loader loaded (ticket 04: the loader marks
    // its sources rows with FIXTURE_USE, and refuses to load a fixture anywhere but locally).
    db.query<{ slug: string }>(
      `select p.slug from public.places p join public.sources s on s.id = p.source_id
       where p.source_id = $1 or (s.acquisition_method = $2 and s.allowed_use = $3) order by p.slug`,
      [FIXTURE_GAZETTEER_SOURCE, LOADER_MARK, FIXTURE_USE],
    ),
    // The fixture accounts (ticket 10) carry roles; one left behind in a hosted database would be an admin nobody owns.
    db.query<{ email: string }>(
      `select email from auth."user" where email like $1 order by email`,
      [`%@${FIXTURE_ACCOUNT_DOMAIN}`],
    ),
  ]).catch((error: Error) => {
    throw new Error(`Reading the database failed: ${error.message}`)
  })
  return [
    ...shops.rows.map((s) => `published demo shop "${s.slug}"`),
    ...places.rows.map((p) => `fixture place "${p.slug}"`),
    ...accounts.rows.map((u) => `fixture account "${u.email}"`),
  ]
}

/**
 * The synthetic staging test data (db/staging-test.sql, STAGING-CONFIG §7): its source, places and terms. Outside the
 * staging host they are problems, like demo data, so a production check fails if any of it ever got there.
 */
export async function stagingTestItems(db: pg.Pool | pg.Client): Promise<string[]> {
  const { rows } = await db
    .query<{ item: string }>(
      `select 'source "' || name || '"' as item from public.sources where id = $1
       union all
       select 'place "' || slug || '"' from public.places where source_id = $1
       union all
       select 'term "' || id || '"' from public.taxonomy_terms where starts_with(id, $2)
       order by 1`,
      [STAGING_TEST_SOURCE, STAGING_TEST_TERM_PREFIX],
    )
    .catch((error: Error) => {
      throw new Error(`Reading the database failed: ${error.message}`)
    })
  return rows.map((r) => `staging test ${r.item}`)
}

/** Whether staging test data is expected: only in the database whose single host the caller named. */
export const stagingTestExpected = (url: string, confirmedHost: string | undefined) => {
  const host = targetHost(url)
  return !!host && host === confirmedHost
}

/**
 * Geo-expansion ticket 01 (ADR-0012 §2): the countries set to `test`, which lets synthetic listings publish. Expected
 * only on a local database or the non-production host named with `--test-on <host>`.
 */
export async function testPublications(db: pg.Pool | pg.Client): Promise<string[]> {
  const { rows } = await db
    .query<{ code: string }>(
      "select code from public.countries where publication = 'test' order by code",
    )
    .catch((error: Error) => {
      throw new Error(`Reading the database failed: ${error.message}`)
    })
  return rows.map((r) => `country "${r.code}" is set to test`)
}

/**
 * Where `test` and the synthetic shops it publishes are expected: a local database, or the one non-production host the
 * caller names with `--test-on <host>` (as `pnpm countries publication … --test-on`). Production is never named.
 */
export const testPublicationExpected = (url: string, confirmedHost: string | undefined) =>
  isLocal(url) || stagingTestExpected(url, confirmedHost)

/**
 * Every shop on synthetic data, whatever its status: a demo shop, or one on a place of a synthetic source (the database's
 * `synthetic_source`, migration 0049: the fixture gazetteer, the staging test data). Synthetic shops never exist in
 * production (owner 2026-11-29, D-084 §2).
 */
export async function syntheticShops(db: pg.Pool | pg.Client): Promise<string[]> {
  const { rows } = await db
    .query<{ slug: string; status: string }>(
      `select s.slug, s.listing_status as status from public.shops s join public.places p on p.id = s.place_id
       where s.is_demo or public.synthetic_source(p.source_id) order by s.slug`,
    )
    .catch((error: Error) => {
      throw new Error(`Reading the database failed: ${error.message}`)
    })
  return rows.map((r) => `shop "${r.slug}" (${r.status}) on synthetic data`)
}

/** What fails the check, by kind: staging test data only where it is not expected. */
export const guardFailures = (
  found: { demo: string[]; osm: string[]; staging: string[] },
  stagingExpected: boolean,
) => ({ demo: found.demo, staging: stagingExpected ? [] : found.staging, osm: found.osm })

/**
 * What fails the check of ADR-0012 §2: a `test` country, and a shop on synthetic data, anywhere but a local database or
 * the host named with `--test-on <host>` (`testExpected`). So a named non-production database can use `test` for what
 * it is for, and production, never named, fails for both.
 */
export const publicationFailures = (
  found: { publication: string[]; synthetic: string[] },
  testExpected: boolean,
) => (testExpected ? { publication: [], synthetic: [] } : found)

/**
 * Positions that come from an OpenStreetMap source (owner 2026-11-18, ticket 42): the map and the link previews would
 * show them without the OpenStreetMap credit the licence asks for (ODbL; OSMF Attribution Guidelines, checked
 * 2026-11-18: credit OpenStreetMap where its data is shown, and an application that uses an OSM-based geocoder credits
 * it). No such source exists yet, so the credit is not built; this fails until it is (docs/review/evidence/42-og).
 */
export async function osmCreditProblems(
  db: pg.Pool | pg.PoolClient | pg.Client,
): Promise<string[]> {
  const { rows } = await db
    .query<{ kind: string; slug: string }>(
      `select 'place' as kind, p.slug from public.places p
         join public.sources s on s.id = p.source_id where s.source_type = 'osm'
       union all
       select 'published shop', sh.slug from public.shops sh
         join public.import_batches b on b.id = sh.import_batch_id
         join public.sources s on s.id = b.source_id
        where s.source_type = 'osm' and sh.listing_status = 'published'
       order by 1, 2`,
    )
    .catch((error: Error) => {
      throw new Error(`Reading the database failed: ${error.message}`)
    })
  return rows.map((r) => `${r.kind} "${r.slug}" comes from an OpenStreetMap source`)
}

/**
 * Geo-expansion ticket 04 (ADR-0012 §3, D-084 §3): every source a place or a coverage polygon comes from names its
 * licence and the attribution that licence asks for, so the methodology page and the map can credit it. The gazetteer
 * loader refuses such a source before it writes (scripts/gazetteer/plan.ts sourceProblems); this finds one that got in
 * another way.
 */
export async function placeSourceProblems(
  db: pg.Pool | pg.PoolClient | pg.Client,
): Promise<string[]> {
  const { rows } = await db
    .query<{
      name: string
      places: number
      polygons: number
      license: boolean
      attribution: boolean
    }>(
      `select s.name,
              (select count(*)::int from public.places p where p.source_id = s.id) as places,
              (select count(*)::int from public.coverage_areas c where c.source_id = s.id) as polygons,
              coalesce(trim(s.license), '') <> '' as license, coalesce(trim(s.attribution), '') <> '' as attribution
       from public.sources s
       where (exists (select from public.places p where p.source_id = s.id)
              or exists (select from public.coverage_areas c where c.source_id = s.id))
         and (coalesce(trim(s.license), '') = '' or coalesce(trim(s.attribution), '') = '')
       order by s.name`,
    )
    .catch((error: Error) => {
      throw new Error(`Reading the database failed: ${error.message}`)
    })
  const uses = (r: (typeof rows)[number]) =>
    [
      r.places ? `${r.places} place${r.places === 1 ? "" : "s"}` : "",
      r.polygons ? `${r.polygons} polygon${r.polygons === 1 ? "" : "s"}` : "",
    ]
      .filter(Boolean)
      .join(", ")
  return rows.map(
    (r) =>
      `source "${r.name}" (${uses(r)}) has no ${[!r.license && "licence", !r.attribution && "attribution"].filter(Boolean).join(" and no ")}`,
  )
}

/**
 * The credits the methodology page must carry for the gazetteer loader's sources (geo-expansion ticket 04, ADR-0012
 * §3: GeoNames, Statbel and CBS under CC BY 4.0, ACT under CC0 credited all the same), by the start of the source's
 * name. A public-domain source needs none (Natural Earth is credited anyway).
 */
export const METHODOLOGY_CREDITS: [string, RegExp][] = [
  ["GeoNames", /GeoNames/],
  ["Statbel", /Statbel/],
  ["CBS", /\bCBS\b/],
  ["ACT", /Administration du cadastre et de la topographie/],
]
export const METHODOLOGY_PAGE = "content/pages/methodology.md"

/**
 * While the gazetteer loader's places exist, each of its sources is credited on the methodology page (`methodology`,
 * the page's text). It fails until the owner approves the credit's words (ticket 05), as osmCreditProblems does for
 * OpenStreetMap: no loaded place is shown without the credit its licence asks for.
 */
export async function gazetteerCreditProblems(
  db: pg.Pool | pg.PoolClient | pg.Client,
  methodology: string,
): Promise<string[]> {
  const { rows } = await db
    .query<{ name: string; license: string }>(
      `select s.name, s.license from public.sources s
       where s.acquisition_method = $1
         and exists (select from public.places p join public.sources o on o.id = p.source_id
                     where o.acquisition_method = $1)
       order by s.name`,
      [LOADER_MARK],
    )
    .catch((error: Error) => {
      throw new Error(`Reading the database failed: ${error.message}`)
    })
  return rows.flatMap((r) => {
    if (r.license === "Public domain") return []
    const credit = METHODOLOGY_CREDITS.find(([start]) => r.name.startsWith(start))
    if (!credit)
      return [`source "${r.name}" has no methodology credit rule (scripts/data-guard.ts)`]
    return credit[1].test(methodology)
      ? []
      : [`source "${r.name}" is not credited on ${METHODOLOGY_PAGE}`]
  })
}

// Run as a script, not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const url = process.env.DATABASE_URL_ADMIN
  if (!url) {
    console.error("Set DATABASE_URL_ADMIN to the database to check.")
    process.exit(1)
  }
  if (guardMode(process.env) === "skip") {
    console.log("Local demo: demo data is expected here; nothing to check.")
    process.exit(0)
  }
  const db = new pg.Client({ connectionString: url })
  await db.connect()
  const [demo, osm, staging, publication, synthetic, credits, methodology] = await Promise.all([
    demoDataProblems(db),
    osmCreditProblems(db),
    stagingTestItems(db),
    testPublications(db),
    syntheticShops(db),
    placeSourceProblems(db),
    gazetteerCreditProblems(db, readFileSync(METHODOLOGY_PAGE, "utf8")),
  ]).finally(() => db.end())
  const named = (flag: string) => {
    const at = process.argv.indexOf(flag)
    return at > 0 ? process.argv[at + 1] : undefined
  }
  // `--staging-test-on <host>`: the staging branch, where the test data belongs (STAGING-CONFIG §7).
  const expected = stagingTestExpected(url, named("--staging-test-on"))
  if (expected && staging.length)
    console.log(`Staging test data, expected on this host: ${staging.length} items.`)
  // `--test-on <host>`: a named non-production database, where a country may be `test` (ADR-0012 §2).
  const failed = {
    credits,
    methodology,
    ...guardFailures({ demo, osm, staging }, expected),
    ...publicationFailures(
      { publication, synthetic },
      testPublicationExpected(url, named("--test-on")),
    ),
  }
  if (failed.demo.length)
    console.error(`Demo data outside demo mode (ticket 06):\n- ${failed.demo.join("\n- ")}`)
  if (failed.staging.length)
    console.error(
      `Staging test data outside the named staging host (STAGING-CONFIG §7):\n- ${failed.staging.join("\n- ")}`,
    )
  if (failed.publication.length)
    console.error(
      `A country set to test outside a local database or the host named with --test-on (ADR-0012 §2):\n- ${failed.publication.join("\n- ")}`,
    )
  if (failed.synthetic.length)
    console.error(
      `Shops on synthetic data outside a local database or the host named with --test-on (ADR-0012 §2):\n- ${failed.synthetic.join("\n- ")}`,
    )
  if (failed.credits.length)
    console.error(
      `A place or polygon source without its licence or attribution (ADR-0012 §3):\n- ${failed.credits.join("\n- ")}`,
    )
  if (failed.methodology.length)
    console.error(
      `Gazetteer places without their sources' credit on the methodology page (ADR-0012 §3, ticket 04):\n- ${failed.methodology.join("\n- ")}`,
    )
  if (failed.osm.length)
    console.error(
      `OpenStreetMap data without its credit on the map and link previews (ticket 42):\n- ${failed.osm.join("\n- ")}`,
    )
  if (Object.values(failed).some((list) => list.length)) process.exit(1)
  console.log(
    "No demo data, no misplaced staging test data, no misplaced test publication or synthetic shop, no place source without its licence and attribution or its methodology credit, and no OpenStreetMap data shown without its credit.",
  )
}
