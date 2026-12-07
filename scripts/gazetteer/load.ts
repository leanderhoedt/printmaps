// `pnpm gazetteer` (geo-expansion ticket 04, ADR-0012 §3–§5, D-084 §3–§5, docs/GAZETTEER.md "Update procedure"): the
// gazetteer loader. It connects as the least-privileged gazetteer_loader role (DATABASE_URL_LOADER, migration 0052),
// never as the owner, and:
//   pnpm gazetteer files [--manifest <file>] <CC>...      the files to download (url, path, zip member), for the
//                                                          GitHub workflow; nothing is downloaded here
//   pnpm gazetteer dry-run --dir <dir> --out <dir> [--manifest <file>] <CC>...
//   pnpm gazetteer apply   --dir <dir> --out <dir> [--manifest <file>] <CC>...
//   pnpm gazetteer rollback <out dir>/rollback.json
//   pnpm gazetteer compare <reviewed report.json> <new report.json>   exit 1 unless both plan the same counts
//   pnpm gazetteer credits [--manifest <file>] <CC>...    exit 1 unless every source these countries use is credited
//                                                          on the methodology page (no database; before any load)
// dry-run and apply take `--expect-checksums <report.json>`: a file the manifest does not pin is accepted only when that
// report (a reviewed dry run's) lists it with its sha256; every file of the load must be listed and match, one
// unlisted or different refuses, and a pinned file keeps its pin. This is how the production load applies the very
// files its reviewed dry run downloaded (GeoNames regenerates its files daily).
// Before any write it checks every source's licence and attribution (fail closed), every file's pinned checksum (a
// changed one fails the run; apply needs every file pinned or expected) and that each country has its countries row. A
// dry run is the whole load in one transaction that is rolled back; apply commits the same transaction. The report
// (report.md, report.json) holds no data beyond counts and names and no credential; apply also writes rollback.json,
// the rows it replaced, for `pnpm gazetteer rollback`. Downloads run on GitHub's network only
// (.github/workflows/gazetteer.yml and gazetteer-production.yml).
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { fileURLToPath } from "node:url"
import pg from "pg"

import { isLocal } from "../../lib/demo-mode.ts"
import {
  creditProblems,
  FIXTURE_USE,
  LOADER_MARK,
  METHODOLOGY_PAGE,
} from "../../lib/gazetteer-source.ts"
import { normalize } from "../../lib/places.ts"
import { readContentDir, readTaxonomy, taxonomyNames } from "../content-sync.ts"
import { redact } from "../redact.ts"
import {
  assignSlugs,
  checksumState,
  landAreaRows,
  planCountry,
  sha256,
  sharedLabels,
  sourceOf,
  sourceProblems,
  type CountryConfig,
  type CountryPlan,
  type CountryRule,
  type Manifest,
  type PlannedPlace,
} from "./plan.ts"

export const MANIFEST = "scripts/gazetteer/sources.json"
export const LOADER_ROLE = "gazetteer_loader"
const TOLERANCE_M = 2000 // shop_place_check's border tolerance (migration 0049, docs/GAZETTEER.md)
// Beyond this, a reference point is far more likely a wrong country or coordinate than a border artefact: 12.5 times the
// tolerance, while Natural Earth 1:10m generalises by about 1 km and its known omissions (enclaves such as
// Baarle-Hertog, 3.5 km) are a few km. Such a place loads only when the manifest acknowledges it (owner §4: never
// silently permitted; docs/GAZETTEER.md "Border tolerance review").
const LIMIT_M = 25_000
const REVIEW_EXAMPLES = 10 // lines of each long review list the Markdown report shows; report.json holds them all

/** The first REVIEW_EXAMPLES lines of a review list, and a line saying how many more report.json holds. */
const capped = <T>(list: T[], line: (x: T) => string, what: string) => [
  ...list.slice(0, REVIEW_EXAMPLES).map(line),
  ...(list.length > REVIEW_EXAMPLES
    ? [`  - and ${list.length - REVIEW_EXAMPLES} more ${what} (report.json lists them all)`]
    : []),
]
const BYTES_PER_KEY = 208 // place_names, measured by ticket 02 (docs/review/evidence/geo-02-place-lookup)

type Client = pg.Client | pg.PoolClient
type Row = Record<string, unknown>
type Planned = PlannedPlace & { country: string }
type Measured = { ref: string; name: string; metres: number }
export type FileState = {
  path: string
  source: string
  bytes: number
  sha256: string
  /** "match" (the manifest's pin), "unpinned" (dry run only), "expected" (listed by --expect-checksums) or "changed". */
  state: string
}
/** The files and sha256 a reviewed dry run's report.json lists (--expect-checksums). */
export type Expected = { path: string; sha256: string }[]
export type Rollback = {
  at: string
  countries: string[]
  sources: string[]
  sourcesUpdated: { id: string; before: Row; after: Row }[]
  coverage: string[]
  inserted: { id: string; after: Row }[]
  updated: { id: string; before: Row; after: Row }[]
}
type CountryReport = {
  plan: Omit<CountryPlan, "places" | "boundary"> & {
    boundary: { name: string; bbox: number[] } | null
  }
  polygon: "inserted" | "kept"
  insert: string[]
  update: string[]
  unchanged: number
  notInExtract: string[]
  /** Reference points against the country's polygon: inside, within the 2 km tolerance, beyond it (all loaded). */
  border: {
    inside: number
    near: Measured[]
    beyond: Measured[]
    far: (Measured & { acknowledged: boolean })[]
  }
  points: { seat: number; municipality: number }
  aliasesAdded: { place: string; names: string[] }[]
  postalCodes: number
  withoutPostal: number
  /** Codes the source no longer lists for a place: kept (a shop may use them), for an editor to review. */
  postalDropped: { place: string; codes: string[] }[]
  /** Labels several places of the country share, in the database and this load together (ticket 03's limit). */
  sameLabel: { label: string; places: string[] }[]
  /** New places whose label an existing place of another source has: the manifest's existingPlaces decides. */
  existing: {
    ref: string
    name: string
    place: string
    decision: "use" | "distinct" | "unmapped"
  }[]
  keysAdded: number
}
export type LoadReport = {
  mode: "dry run" | "applied"
  at: string
  fixture: boolean
  files: FileState[]
  sources: {
    key: string
    name: string
    license: string
    version: string
    attribution: string
    row: string
  }[]
  refused: string[]
  countries: Record<string, CountryReport>
  growth: Record<string, number>
}

export function readManifest(path = MANIFEST): Manifest {
  return JSON.parse(readFileSync(path, "utf8")) as Manifest
}

/** The paths a country list needs, with their sources, in manifest order. */
function filesFor(manifest: Manifest, countries: string[]) {
  const paths = new Set(
    countries.flatMap((code) => {
      const c = manifest.countries[code]
      if (!c) return []
      return [
        c.places,
        c.alternateNames,
        c.admin1,
        c.boundary.file,
        c.landArea.file,
        c.postal?.file ?? "",
      ]
    }),
  )
  return Object.entries(manifest.sources).flatMap(([key, s]) =>
    s.files.filter((f) => paths.has(f.path)).map((f) => ({ ...f, source: key })),
  )
}

/**
 * Reads each file the countries need from `dir` and checks it against its pinned checksum. With `expected` (a reviewed
 * dry run's files), the list must name exactly the files this load needs, each once, and every file must match its
 * entry ("changed" otherwise); a file the manifest does not pin is then "expected", and a pinned one keeps its pin.
 */
export function verifyFiles(
  manifest: Manifest,
  dir: string,
  countries: string[],
  expected?: Expected,
) {
  const files: FileState[] = []
  const texts = new Map<string, string>()
  const needed = filesFor(manifest, countries)
  const listed = new Map(expected?.map((e) => [e.path, e.sha256]))
  if (expected) {
    const twice = expected.filter((e, i) => expected.findIndex((x) => x.path === e.path) !== i)
    const missing = needed.filter((f) => !listed.has(f.path))
    const extra = [...listed.keys()].filter((path) => !needed.some((f) => f.path === path))
    const problems = [
      twice.length && `listed twice: ${twice.map((e) => e.path).join(", ")}`,
      missing.length && `not listed: ${missing.map((f) => f.path).join(", ")}`,
      extra.length && `listed but not used by this load: ${extra.join(", ")}`,
    ].filter(Boolean)
    if (problems.length)
      throw new Error(
        `The expected checksums do not fit this load's files (${problems.join("; ")}).`,
      )
  }
  for (const f of needed) {
    const at = join(dir, f.path)
    if (!existsSync(at)) throw new Error(`${f.path} is missing in ${dir}.`)
    const bytes = readFileSync(at)
    const pin = checksumState(bytes, f.checksum)
    const state = !expected
      ? pin
      : sha256(bytes) !== listed.get(f.path)
        ? "changed"
        : pin === "unpinned"
          ? "expected"
          : pin
    files.push({
      path: f.path,
      source: f.source,
      bytes: bytes.length,
      sha256: sha256(bytes),
      state,
    })
    texts.set(f.path, bytes.toString("utf8"))
  }
  return { files, read: (path: string) => texts.get(path)! }
}

/**
 * A country's land-area rows: text formats through landAreaRows, a SQLite file through its query (read-only). A query
 * the file cannot answer throws with the file's tables and columns, so the first dry run says what to configure.
 */
export function landRows(
  config: CountryConfig["landArea"],
  dir: string,
  read: (path: string) => string,
) {
  if (config.format !== "sqlite") return landAreaRows(read(config.file), config)
  const db = new DatabaseSync(join(dir, config.file), { readOnly: true })
  try {
    return db.prepare(config.query ?? "").all() as Record<string, unknown>[]
  } catch (error) {
    const tables = db
      .prepare("select name from sqlite_master where type = 'table' order by name")
      .all()
      .map((t) => {
        const name = String(t.name)
        const columns = db
          .prepare("select name from pragma_table_info(?)")
          .all(name)
          .map((c) => String(c.name))
        return `${name}(${columns.join(", ")})`
      })
    throw new Error(`${(error as Error).message}; the file has: ${tables.join("; ")}`)
  } finally {
    db.close()
  }
}

/** Every taxonomy label and alias, folded as search folds it, with its term (FR-037, content:sync's check). */
export function taxonomyKeys(sources = readContentDir()) {
  const keys = new Map<string, string>()
  for (const [, id, names] of taxonomyNames(readTaxonomy(sources, { demo: false })))
    for (const name of names) keys.set(normalize(name), id)
  return keys
}

// The columns a reload may change. Never id, slug, country, source_id or source_ref (migration 0052's grants).
const COLUMNS = [
  "name_en",
  "name_nl",
  "name_fr",
  "name_de",
  "official_names",
  "aliases",
  "municipality",
  "region",
  "region_code",
  "province",
  "postal_codes",
  "population",
  "land_area_km2",
] as const
const RECORD = `id uuid, slug text, country text, source_ref text, name_en text, name_nl text, name_fr text,
  name_de text, official_names jsonb, aliases text[], municipality text, region text, region_code text, province text,
  postal_codes text[], population bigint, land_area_km2 numeric, source_id uuid, lng float8, lat float8`
const POINT =
  "extensions.st_setsrid(extensions.st_makepoint(r.lng, r.lat), 4326)::extensions.geography"
const SOURCE_COLUMNS = ["origin_url", "license", "attribution", "version", "captured_at"] as const

/** Values as both sides of a comparison hold them: numbers as numbers, sorted keys, no undefined. */
function normalizeValue(value: unknown): unknown {
  if (value === undefined || value === null) return null
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) return Number(value)
  if (Array.isArray(value)) return value
  if (typeof value === "object")
    return Object.fromEntries(Object.entries(value as Row).sort(([a], [b]) => a.localeCompare(b)))
  return value
}
const same = (a: unknown, b: unknown) =>
  JSON.stringify(normalizeValue(a)) === JSON.stringify(normalizeValue(b))
// A label as search reads it: name and region folded by place_key's rule (normalize), as place_within compares them.
const labelKey = (country: string, name: string, region: string | null) =>
  `${country}|${normalize(name)}|${normalize(region ?? "")}`

async function assertLoader(db: Client) {
  const { rows } = await db.query<{ role: string }>("select current_user as role")
  if (rows[0]?.role !== LOADER_ROLE)
    throw new Error(`Connect as ${LOADER_ROLE} (DATABASE_URL_LOADER), not as ${rows[0]?.role}.`)
}

type Options = {
  manifest: Manifest
  dir: string
  countries: string[]
  apply: boolean
  /** A reviewed dry run's files: accepted in place of a manifest pin (docs/GAZETTEER.md "Production load"). */
  expected?: Expected
  taxonomy?: Map<string, string>
  now?: Date
}

/** Refuses a list of countries that is empty or names one the manifest has no config for. */
function assertKnown(manifest: Manifest, countries: string[]) {
  const unknown = countries.filter((c) => !manifest.countries[c])
  if (unknown.length || !countries.length)
    throw new Error(
      `No country config in the manifest for: ${unknown.join(", ") || "(none given)"}.`,
    )
}

/**
 * The credits missing on the methodology page for every source the countries use (the manifest's, not the database's):
 * the rule `pnpm data:guard` applies to loaded places, asked before the load so that no place is loaded uncredited.
 */
export function manifestCreditProblems(
  manifest: Manifest,
  countries: string[],
  methodology: string,
) {
  assertKnown(manifest, countries)
  const used = new Set(filesFor(manifest, countries).map((f) => f.source))
  return creditProblems(
    Object.entries(manifest.sources)
      .filter(([key]) => used.has(key))
      .map(([, s]) => s),
    methodology,
  )
}

/** Step 1, before any write: licences, the countries the manifest knows, the role, every file's checksum. */
async function preflight(db: Client, { manifest, dir, countries, apply, expected }: Options) {
  const problems = sourceProblems(manifest)
  if (problems.length)
    throw new Error(`The sources are not approved for loading:\n- ${problems.join("\n- ")}`)
  assertKnown(manifest, countries)
  await assertLoader(db)
  const verified = verifyFiles(manifest, dir, countries, expected)
  const changed = verified.files.filter((f) => f.state === "changed")
  if (changed.length)
    throw new Error(
      `Checksum changed: ${changed.map((f) => `${f.path} (now sha256:${f.sha256})`).join(", ")}.`,
    )
  if (apply && verified.files.some((f) => f.state === "unpinned"))
    throw new Error(
      "Pin every file's checksum in the manifest (from a reviewed dry run), or pass --expect-checksums <that dry run's report.json>, before applying.",
    )
  return verified
}

/** Step 2: each country's plan; a country without its countries row, or with a problem, is refused. */
async function planCountries(
  db: Client,
  options: Options,
  read: (path: string) => string,
  report: LoadReport,
): Promise<CountryPlan[]> {
  const { rows: rules } = await db.query<CountryRule>(
    "select code, name_en, postal_check, postal_pattern, postal_key from public.countries where code = any($1)",
    [options.countries],
  )
  const taxonomy = options.taxonomy ?? taxonomyKeys()
  const plans: CountryPlan[] = []
  for (const code of options.countries) {
    const rule = rules.find((r) => r.code === code)
    if (!rule) {
      report.refused.push(
        `${code}: no countries row; its wave ticket creates it (closed) before a load`,
      )
      continue
    }
    const config = options.manifest.countries[code]!
    let land: Record<string, unknown>[]
    try {
      land = landRows(config.landArea, options.dir, read)
    } catch (error) {
      report.refused.push(
        `${code}: the land-area file could not be read: ${(error as Error).message}`,
      )
      continue
    }
    const plan = planCountry(code, config, read, rule, taxonomy, land)
    for (const p of plan.problems) report.refused.push(`${code}: ${p}`)
    plans.push(plan)
  }
  return plans
}

/**
 * Step 3: one sources row per source, the loader's own, found by its name: inserted on the first load, its version
 * (with a digest of its files' checksums), licence, attribution and origin updated when they change, so places keep
 * one (source_id, source_ref) across versions. A second identical load writes nothing here.
 */
async function writeSources(
  db: Client,
  manifest: Manifest,
  files: FileState[],
  report: LoadReport,
  rollback: Rollback,
) {
  const ids = new Map<string, string>()
  for (const key of new Set(files.map((f) => f.source))) {
    const s = manifest.sources[key]!
    const digest = sha256(
      Buffer.from(
        files
          .filter((f) => f.source === key)
          .map((f) => `${f.path}:${f.sha256}`)
          .join("\n"),
      ),
    )
    const wanted = { origin_url: s.originUrl, license: s.license, attribution: s.attribution }
    const version = `${s.version}; files sha256 ${digest.slice(0, 16)}`
    const { rows } = await db.query<{ id: string; row: Row }>(
      `select s.id, to_jsonb(s) as row from public.sources s
       where s.acquisition_method = $1 and s.name = $2 order by s.captured_at, s.id`,
      [LOADER_MARK, s.name],
    )
    let row = "reused"
    let id = rows[0]?.id
    if (!id) {
      const added = await db.query<{ id: string }>(
        `insert into public.sources (source_type, name, origin_url, license, attribution, version, acquisition_method,
                                     allowed_use)
         values ('other', $1, $2, $3, $4, $5, $6, $7) returning id`,
        [
          s.name,
          s.originUrl,
          s.license,
          s.attribution,
          version,
          LOADER_MARK,
          manifest.fixture ? FIXTURE_USE : null,
        ],
      )
      id = added.rows[0]!.id
      rollback.sources.push(id)
      row = "inserted"
    } else {
      const before = rows[0]!.row
      if (before.version !== version || Object.entries(wanted).some(([k, v]) => before[k] !== v)) {
        const { rows: after } = await db.query<{ row: Row }>(
          `update public.sources s set origin_url = $2, license = $3, attribution = $4, version = $5,
                  captured_at = now()
           where s.id = $1 returning to_jsonb(s) as row`,
          [id, s.originUrl, s.license, s.attribution, version],
        )
        rollback.sourcesUpdated.push({ id, before, after: after[0]!.row })
        row = `updated from ${String(before.version)}`
      }
    }
    ids.set(key, id)
    report.sources.push({
      key,
      name: s.name,
      license: s.license,
      version,
      attribution: s.attribution,
      row,
    })
  }
  return ids
}

/** Step 4: a country without a polygon gets Natural Earth's (exactly one feature, checked in the plan); one with a
 * polygon keeps it. The loader never replaces a polygon (no update right; it deletes only its own, on rollback). */
async function writePolygons(
  db: Client,
  manifest: Manifest,
  plans: CountryPlan[],
  sourceIds: Map<string, string>,
  rollback: Rollback,
) {
  const { rows } = await db.query<{ country: string }>(
    "select country from public.coverage_areas where country = any($1)",
    [plans.map((p) => p.country)],
  )
  const inserted = new Set<string>()
  for (const plan of plans) {
    if (rows.some((c) => c.country === plan.country)) continue
    await db.query(
      `insert into public.coverage_areas (country, boundary, source_id)
       values ($1, extensions.st_setsrid(extensions.st_geomfromgeojson($2), 4326)::extensions.geography, $3)`,
      [
        plan.country,
        JSON.stringify(plan.boundary!.geometry),
        sourceIds.get(sourceOf(manifest, manifest.countries[plan.country]!.boundary.file)!),
      ],
    )
    rollback.coverage.push(plan.country)
    inserted.add(plan.country)
  }
  return inserted
}

/**
 * Step 5, the border measurement (ADR-0012 §4): each reference point inside its polygon, outside but within the 2 km
 * tolerance, or beyond it. All load: a place's country is the gazetteer's, never the polygon's; a shop in a place
 * beyond the tolerance (Baarle-Hertog's enclave) is listed at city level without a map point (docs/GAZETTEER.md), and
 * the report lists the place for review. Only swapped coordinates, an invalid point, are left out.
 */
async function measureBorder(
  db: Client,
  options: Options,
  plans: CountryPlan[],
  reports: Record<string, CountryReport>,
  refused: string[],
) {
  const all: Planned[] = plans.flatMap((plan) =>
    plan.places.map((p) => ({ ...p, country: plan.country })),
  )
  const { rows } = await db.query<{
    i: number
    inside: boolean
    near: boolean
    metres: number
    swapped: boolean
  }>(
    `select t.i, extensions.st_intersects(c.boundary, t.p) as inside,
            extensions.st_dwithin(c.boundary, t.p, $4) as near,
            round(extensions.st_distance(c.boundary, t.p))::float8 as metres,
            extensions.st_dwithin(c.boundary, extensions.st_setsrid(extensions.st_makepoint(t.lat, t.lng), 4326)
                                              ::extensions.geography, $4) as swapped
     from (select i, country, lng, lat,
                  extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography as p
           from unnest($1::text[], $2::float8[], $3::float8[]) with ordinality as u(country, lng, lat, i)) t
     join public.coverage_areas c on c.country = t.country order by t.i`,
    [all.map((p) => p.country), all.map((p) => p.lng), all.map((p) => p.lat), TOLERANCE_M],
  )
  const loadable: Planned[] = []
  for (const b of rows) {
    const p = all[b.i - 1]!
    const c = reports[p.country]!
    const measured = { ref: p.source_ref, name: p.name_en, metres: b.metres }
    if (b.inside) c.border.inside++
    else if (b.near) c.border.near.push(measured)
    else if (b.swapped) {
      c.plan.leftOut.push({
        ref: p.source_ref,
        name: p.name_en,
        reason: "reference point looks swapped (latitude and longitude): not a valid point",
      })
      continue
    } else if (b.metres <= LIMIT_M) c.border.beyond.push(measured)
    else {
      // Far beyond: a decision in the manifest (beyondBorder, the reviewed reason) or no apply.
      const acknowledged =
        !!options.manifest.countries[p.country]!.beyondBorder?.[p.source_ref]?.trim()
      c.border.far.push({ ...measured, acknowledged })
      if (!acknowledged && options.apply)
        refused.push(
          `${p.country}: ${p.name_en} (${p.source_ref}) lies ${(b.metres / 1000).toFixed(1)} km outside ${p.country}'s polygon; acknowledge it in the manifest's beyondBorder with the reviewed reason, or correct the source`,
        )
    }
    loadable.push(p)
  }
  return loadable
}

type Diff = { inserts: Row[]; updates: Row[] }

/**
 * Step 6: what to insert and update. A place matches by (source_id, source_ref) of its source's row; a source_ref the
 * country already has under another of the loader's sources refuses the load (a renamed source would duplicate it). A
 * new place whose label (English name and region) an existing place of another source has needs the manifest's
 * existingPlaces decision: `use` that place (the new one is not loaded), or `distinct` (it is); without one, apply is
 * refused and the dry run lists it (owner §3: no silent duplicate; places are matched by source reference, never by
 * their name alone).
 */
async function diffPlaces(
  db: Client,
  options: Options,
  loadable: Planned[],
  sourceIds: Map<string, string>,
  reports: Record<string, CountryReport>,
  refused: string[],
): Promise<Diff> {
  const { manifest } = options
  const diff: Diff = { inserts: [], updates: [] }
  const { rows: slugRows } = await db.query<{ slug: string }>("select slug from public.places")
  const taken = new Set(slugRows.map((r) => r.slug))
  for (const country of options.countries) {
    const report = reports[country]
    if (!report) continue
    const config = manifest.countries[country]!
    const sourceId = sourceIds.get(sourceOf(manifest, config.places)!)!
    const planned = loadable.filter((p) => p.country === country)
    const refs = planned.map((p) => p.source_ref)

    const { rows: elsewhere } = await db.query<{ slug: string; source_ref: string; name: string }>(
      `select p.slug, p.source_ref, s.name from public.places p join public.sources s on s.id = p.source_id
       where s.acquisition_method = $1 and p.source_id <> $2 and p.country = $3 and p.source_ref = any($4)`,
      [LOADER_MARK, sourceId, country, refs],
    )
    for (const e of elsewhere)
      refused.push(
        `${country}: source_ref ${e.source_ref} is already the place "${e.slug}" of the loader's source "${e.name}"; a renamed source would duplicate it`,
      )

    const { rows: inCountry } = await db.query<
      Row & {
        id: string
        slug: string
        source_id: string
        source_ref: string | null
        lng: number
        lat: number
      }
    >(
      `select p.id, p.slug, p.source_id, p.source_ref, ${COLUMNS.map((c) => `p.${c}`).join(", ")},
              extensions.st_x(p.reference_point::extensions.geometry) as lng,
              extensions.st_y(p.reference_point::extensions.geometry) as lat
       from public.places p where p.country = $1`,
      [country],
    )
    const own = new Map(
      inCountry.filter((e) => e.source_id === sourceId).map((e) => [e.source_ref, e]),
    )
    const others = inCountry.filter((e) => e.source_id !== sourceId)
    const seen = new Set<string>()
    const record = (p: Planned, extra: Row): Row => ({
      country,
      source_ref: p.source_ref,
      ...Object.fromEntries(COLUMNS.map((c) => [c, p[c]])),
      source_id: sourceId,
      lng: p.lng,
      lat: p.lat,
      ...extra,
    })
    const keys = (p: Planned) =>
      new Set(
        [
          p.name_en,
          p.name_nl,
          p.name_fr,
          p.name_de,
          ...Object.values(p.official_names),
          ...p.aliases,
        ]
          .filter((n): n is string => !!n)
          .map(normalize),
      ).size

    const fresh: Planned[] = []
    for (const p of planned) {
      const e = own.get(p.source_ref)
      if (!e) {
        const twins = others.filter(
          (o) =>
            labelKey(country, String(o.name_en), o.region as string | null) ===
            labelKey(country, p.name_en, p.region),
        )
        const decision = config.existingPlaces?.[p.source_ref]
        let use = false
        for (const twin of twins) {
          const d =
            decision && "use" in decision && decision.use === twin.slug
              ? "use"
              : decision && "distinct" in decision && decision.distinct === twin.slug
                ? "distinct"
                : "unmapped"
          report.existing.push({
            ref: p.source_ref,
            name: p.name_en,
            place: twin.slug,
            decision: d,
          })
          if (d === "use") use = true
          if (d === "unmapped" && options.apply)
            refused.push(
              `${country}: ${p.name_en} (${p.source_ref}) has the label of the existing place "${twin.slug}"; say in the manifest's existingPlaces whether to use it or load a distinct place`,
            )
        }
        if (!use) fresh.push(p)
        continue
      }
      seen.add(e.id)
      // A code the source no longer lists stays (a shop may use it), listed for an editor to review.
      const before = e.postal_codes as string[]
      const dropped = before.filter((code) => !p.postal_codes.includes(code))
      if (dropped.length) report.postalDropped.push({ place: e.slug, codes: dropped })
      const next = record(p, {
        id: e.id,
        postal_codes: [...new Set([...before, ...p.postal_codes])].sort(),
      })
      const unchanged =
        COLUMNS.every((c) => same(e[c], next[c])) &&
        Math.abs(e.lng - p.lng) < 1e-7 &&
        Math.abs(e.lat - p.lat) < 1e-7
      if (unchanged) {
        report.unchanged++
        continue
      }
      diff.updates.push(next)
      report.update.push(`${e.slug} (${p.name_en})`)
      const added = p.aliases.filter((a) => !(e.aliases as string[]).includes(a))
      if (added.length) report.aliasesAdded.push({ place: e.slug, names: added })
    }
    for (const e of own.values())
      if (!seen.has(e.id)) report.notInExtract.push(`${e.slug} (${String(e.name_en)})`)

    const slugs = assignSlugs(
      fresh.map((p) => ({ ...p, country })),
      taken,
    )
    for (const p of fresh) {
      const slug = slugs.get(p.source_ref)!
      taken.add(slug)
      diff.inserts.push(record(p, { slug }))
      report.insert.push(`${slug} (${p.name_en})`)
      if (p.aliases.length) report.aliasesAdded.push({ place: slug, names: p.aliases })
      report.keysAdded += keys(p)
    }
    // Labels shared in the country once this load is in: the database's places and the new ones together.
    report.sameLabel = sharedLabels([
      ...inCountry.map((e) => {
        const p = planned.find((x) => e.source_id === sourceId && x.source_ref === e.source_ref)
        return {
          place: e.slug,
          name: p?.name_en ?? String(e.name_en),
          region: p ? p.region : (e.region as string | null),
        }
      }),
      ...fresh.map((p) => ({ place: slugs.get(p.source_ref)!, name: p.name_en, region: p.region })),
    ])
  }
  return diff
}

/** Step 7: the writes, set-based, with each changed row's before and after image for the rollback. */
async function writePlaces(db: Client, diff: Diff, rollback: Rollback) {
  const snapshot = async (ids: string[]) =>
    new Map(
      (
        await db.query<{ id: string; row: Row }>(
          "select p.id, to_jsonb(p) as row from public.places p where p.id = any($1)",
          [ids],
        )
      ).rows.map((r) => [r.id, r.row]),
    )
  const before = await snapshot(diff.updates.map((u) => u.id as string))
  const inserted = diff.inserts.length
    ? (
        await db.query<{ id: string }>(
          `insert into public.places (slug, country, source_ref, source_id, ${COLUMNS.join(", ")}, reference_point)
           select r.slug, r.country, r.source_ref, r.source_id, ${COLUMNS.map((c) => `r.${c}`).join(", ")}, ${POINT}
           from jsonb_to_recordset($1) as r(${RECORD}) returning id`,
          [JSON.stringify(diff.inserts)],
        )
      ).rows.map((r) => r.id)
    : []
  if (diff.updates.length)
    await db.query(
      `update public.places p set ${COLUMNS.map((c) => `${c} = r.${c}`).join(", ")}, reference_point = ${POINT}
       from jsonb_to_recordset($1) as r(${RECORD}) where p.id = r.id`,
      [JSON.stringify(diff.updates)],
    )
  const after = await snapshot([...inserted, ...before.keys()])
  rollback.inserted = inserted.map((id) => ({ id, after: after.get(id)! }))
  rollback.updated = [...before].map(([id, row]) => ({ id, before: row, after: after.get(id)! }))
}

const sizes = async (db: Client) =>
  (
    await db.query<{ name: string; bytes: string }>(
      `select r as name, pg_total_relation_size(('public.' || r)::regclass)::text as bytes
       from unnest(array['places', 'place_names', 'coverage_areas']) r`,
    )
  ).rows

/**
 * One load: every country's plan, written in one transaction (rolled back for a dry run, committed for apply). Throws,
 * writing nothing, when a source fails its licence check, a file its checksum, or the role is not the loader's; a
 * refusal (a missing countries row, a source_ref of another source, an unmapped duplicate or an undecided English name on
 * apply) writes nothing.
 */
export async function runLoad(
  db: Client,
  options: Options,
): Promise<{ report: LoadReport; rollback: Rollback | null }> {
  const { files, read } = await preflight(db, options)
  const at = (options.now ?? new Date()).toISOString()
  const report: LoadReport = {
    mode: options.apply ? "applied" : "dry run",
    at,
    fixture: options.manifest.fixture,
    files,
    sources: [],
    refused: [],
    countries: {},
    growth: {},
  }
  const plans = await planCountries(db, options, read, report)
  if (report.refused.length) return { report, rollback: null }
  for (const plan of plans) {
    const { places, boundary, ...rest } = plan
    report.countries[plan.country] = {
      plan: { ...rest, boundary: boundary && { name: boundary.name, bbox: boundary.bbox } },
      polygon: "kept",
      insert: [],
      update: [],
      unchanged: 0,
      notInExtract: [],
      border: { inside: 0, near: [], beyond: [], far: [] },
      points: {
        seat: places.filter((p) => p.point === "seat").length,
        municipality: places.filter((p) => p.point === "municipality").length,
      },
      aliasesAdded: [],
      postalCodes: new Set(places.flatMap((p) => p.postal_codes)).size,
      withoutPostal: places.filter((p) => !p.postal_codes.length).length,
      postalDropped: [],
      sameLabel: [],
      existing: [],
      keysAdded: 0,
    }
  }
  // English names (D-085): apply needs the owner's decision on every candidate GeoNames does not settle by itself.
  if (options.apply)
    for (const plan of plans) {
      const needed = Map.groupBy(
        plan.englishCandidates.filter((c) => c.status === "decision needed"),
        (c) => c.ref,
      )
      for (const [ref, list] of needed)
        report.refused.push(
          `${plan.country}: ${list[0]!.name_en} (${ref}) has English names without a decision (${list.map((c) => `"${c.candidate}"`).join(", ")}); record in the manifest's nameEn the English name, or the local name to reject them`,
        )
    }
  if (report.refused.length) return { report, rollback: null }

  const rollback: Rollback = {
    at,
    countries: options.countries,
    sources: [],
    sourcesUpdated: [],
    coverage: [],
    inserted: [],
    updated: [],
  }
  await db.query("begin")
  try {
    await db.query("select pg_advisory_xact_lock(hashtext('public.gazetteer_load'))")
    const before = await sizes(db)
    const sourceIds = await writeSources(db, options.manifest, files, report, rollback)
    for (const code of await writePolygons(db, options.manifest, plans, sourceIds, rollback))
      report.countries[code]!.polygon = "inserted"
    const loadable = await measureBorder(db, options, plans, report.countries, report.refused)
    const diff = await diffPlaces(
      db,
      options,
      loadable,
      sourceIds,
      report.countries,
      report.refused,
    )
    if (report.refused.length) {
      await db.query("rollback")
      return { report, rollback: null }
    }
    await writePlaces(db, diff, rollback)
    const after = await sizes(db)
    for (const b of before)
      report.growth[b.name] = Number(after.find((a) => a.name === b.name)!.bytes) - Number(b.bytes)
    report.growth.place_names_estimate =
      Object.values(report.countries).reduce((n, c) => n + c.keysAdded, 0) * BYTES_PER_KEY
    await db.query(options.apply ? "commit" : "rollback")
  } catch (error) {
    await db.query("rollback")
    throw error
  }
  return { report, rollback: options.apply ? rollback : null }
}

/** A foreign-key refusal (23503) as the operator should read it; anything else as it is. */
async function refusedIfReferenced<T>(work: Promise<T>, what: string, by: string): Promise<T> {
  try {
    return await work
  } catch (error) {
    if ((error as { code?: string }).code === "23503")
      throw new Error(
        `${what} this load inserted is referenced now (${by}): nothing was rolled back.`,
      )
    throw error
  }
}

/**
 * Undoes one applied load in one transaction: restores the places and sources rows it updated, deletes the places,
 * polygons and sources rows it inserted. Refuses, changing nothing, when a row changed after the load (roll back the
 * later load first) or a row it inserted is referenced now (the foreign keys refuse the delete).
 */
export async function rollbackLoad(db: Client, rollback: Rollback) {
  await assertLoader(db)
  await db.query("begin")
  try {
    await db.query("select pg_advisory_xact_lock(hashtext('public.gazetteer_load'))")
    const check = async (table: "places" | "sources", expected: { id: string; after: Row }[]) => {
      const { rows } = await db.query<{ id: string; row: Row }>(
        `select t.id, to_jsonb(t) as row from public.${table} t where t.id = any($1)`,
        [expected.map((e) => e.id)],
      )
      const now = new Map(rows.map((r) => [r.id, r.row]))
      const moved = expected.filter((e) => !same(now.get(e.id), e.after))
      if (moved.length)
        throw new Error(
          `${moved.length} ${table} row(s) changed after this load (${moved.map((m) => String(m.after.slug ?? m.after.name ?? m.id)).join(", ")}): roll back the later load first.`,
        )
    }
    await check("places", [...rollback.inserted, ...rollback.updated])
    await check("sources", rollback.sourcesUpdated)
    if (rollback.updated.length)
      await db.query(
        `update public.places p set ${COLUMNS.map((c) => `${c} = r.${c}`).join(", ")}, reference_point = r.reference_point
         from jsonb_populate_recordset(null::public.places, $1) r where p.id = r.id`,
        [JSON.stringify(rollback.updated.map((u) => u.before))],
      )
    if (rollback.sourcesUpdated.length)
      await db.query(
        `update public.sources s set ${SOURCE_COLUMNS.map((c) => `${c} = r.${c}`).join(", ")}
         from jsonb_populate_recordset(null::public.sources, $1) r where s.id = r.id`,
        [JSON.stringify(rollback.sourcesUpdated.map((u) => u.before))],
      )
    await refusedIfReferenced(
      db.query("delete from public.places where id = any($1)", [
        rollback.inserted.map((i) => i.id),
      ]),
      "A place",
      "a shop or nomination uses it",
    )
    // The polygons this load added, by country (the key); the loader's policy lets it delete only its own.
    await db.query("delete from public.coverage_areas where country = any($1)", [rollback.coverage])
    await refusedIfReferenced(
      db.query("delete from public.sources where id = any($1)", [rollback.sources]),
      "A sources row",
      "a place or polygon of another load uses it",
    )
    await db.query("commit")
  } catch (error) {
    await db.query("rollback")
    throw error
  }
}

/** The report as Markdown, for the reviewer and the workflow's artifact. */
export function renderReport(r: LoadReport): string {
  const lines = [
    `# Gazetteer load: ${r.mode}${r.fixture ? " (labelled fixture extract)" : ""}`,
    "",
    `${r.at}. Countries: ${Object.keys(r.countries).join(", ") || "none"}.`,
    "",
    "## Files",
    "",
    "| File | Source | Bytes | sha256 | Checksum |",
    "|---|---|---|---|---|",
    ...r.files.map((f) => `| ${f.path} | ${f.source} | ${f.bytes} | ${f.sha256} | ${f.state} |`),
  ]
  if (r.refused.length)
    lines.push("", "## Refused (nothing was written)", "", ...r.refused.map((x) => `- ${x}`))
  if (r.sources.length)
    lines.push(
      "",
      "## Sources",
      "",
      ...r.sources.map(
        (s) =>
          `- ${s.name}, ${s.license}, ${s.version} (${s.row}). Attribution: "${s.attribution}"`,
      ),
    )
  for (const [code, c] of Object.entries(r.countries)) {
    const p = c.plan
    const taxonomy = p.leftOut.filter((l) => l.reason.includes("taxonomy term"))
    const needed = p.englishCandidates.filter((x) => x.status === "decision needed").length
    lines.push(
      "",
      `## ${code}`,
      "",
      `- Polygon: ${p.boundary?.name ?? "none"} (bbox ${p.boundary?.bbox.map((n) => n.toFixed(3)).join(", ") ?? "-"}), ${c.polygon}.`,
      `- Places: ${c.insert.length} new, ${c.update.length} changed, ${c.unchanged} unchanged, ${p.leftOut.length} left out, ${c.notInExtract.length} in the database but not in this extract (kept).`,
      `- Reference points: ${c.points.seat} from the seat, ${c.points.municipality} from the municipality's own point.`,
      `- Border (2 km tolerance): ${c.border.inside} inside the polygon, ${c.border.near.length} outside but within the tolerance, ${c.border.beyond.length} beyond it, ${c.border.far.length} more than 25 km outside. All load (the far ones only when the manifest acknowledges them); review each listed place.`,
      ...c.border.near.map(
        (n) => `  - within the tolerance: ${n.name} (${n.ref}), ${n.metres} m outside`,
      ),
      ...c.border.beyond.map(
        (n) =>
          `  - beyond the tolerance: ${n.name} (${n.ref}), ${n.metres} m outside; a shop there is listed at city level, without a map point`,
      ),
      ...c.border.far.map(
        (n) =>
          `  - more than 25 km outside: ${n.name} (${n.ref}), ${n.metres} m; ${n.acknowledged ? "acknowledged in the manifest (beyondBorder)" : "needs a decision in the manifest's beyondBorder (apply refuses)"}`,
      ),
      `- Postal codes: ${c.postalCodes} distinct codes by key; ${c.withoutPostal} places without one; ${p.postalMatchedByMap.length} rows with a stale code joined through the manifest's postal.staleCodes; ${p.postalMatchedByName.length} rows with a stale code joined by their place name to exactly one current town of their admin1 within 10 km; ${p.postalUnmatched} postal rows matched no municipality; ${p.postalRefused.length} refused by ${code}'s rule; ${c.postalDropped.length} places with codes the source dropped (kept).`,
      ...p.postalRefused.map((x) => `  - refused: ${x.code} (${x.reason})`),
      ...capped(
        p.postalMatchedByMap,
        (x) => `  - joined by the map: ${x.postal} ${x.place}, ${x.stale} to ${x.code}`,
        "rows joined by the map",
      ),
      ...capped(
        p.postalMatchedByName,
        (x) =>
          `  - joined by name: ${x.postal} ${x.place} to ${x.town}${x.km === null ? " (the row has no point)" : `, ${x.km} km away`}`,
        "rows joined by name",
      ),
      ...p.postalUnmatchedBy.map(
        (u) =>
          `  - unmatched: ${u.rows} row(s) whose joined column holds "${u.value}", no municipality of the extract (e.g. ${u.examples.join("; ")})`,
      ),
      ...(p.postalUnmatchedHidden
        ? [`  - and ${p.postalUnmatchedHidden} more group(s) of unmatched rows, not listed`]
        : []),
      ...c.postalDropped.map(
        (x) => `  - dropped by the source, kept for review: ${x.place}: ${x.codes.join(", ")}`,
      ),
      `- Names: ${c.aliasesAdded.reduce((n, a) => n + a.names.length, 0)} aliases added; ${p.aliasCollisions.length} aliases left out as taxonomy collisions; ${p.aliasesMisleading.length} left out as names of a town in another municipality; ${taxonomy.length} places left out by the taxonomy policy (FR-054.4); ${c.sameLabel.length} labels shared by several places; ${p.exonyms.length} English names that are not the local name (review); ${p.adminWords.length} names that still hold an administrative word (review).`,
      `- Official names: ${p.nameDiffers.length} differ from GeoNames' name (the national statistics name is used); ${p.englishCandidates.length} English candidates, ${needed} of them need a decision in the manifest's nameEn (apply refuses until then); ${p.aliasesDropped.length} aliases dropped as descriptions or administrative forms.`,
      ...capped(
        p.nameDiffers,
        (x) => `  - official name ${x.national} (${x.ref}), GeoNames ${x.geonames} (an alias)`,
        "names that differ",
      ),
      ...capped(
        [...p.englishCandidates].sort(
          (a, b) => Number(b.status === "decision needed") - Number(a.status === "decision needed"),
        ),
        (x) => `  - English candidate "${x.candidate}" for ${x.name_en} (${x.ref}): ${x.status}`,
        "English candidates",
      ),
      ...capped(
        p.aliasesDropped,
        (x) => `  - alias dropped: "${x.name}" (${x.ref}), ${x.reason}`,
        "aliases dropped",
      ),
      ...p.exonyms.map(
        (x) =>
          `  - English name: ${x.name_en} (${x.ref}), locally ${x.local}; ${x.by === "manifest" ? `decided in the manifest (GeoNames: ${x.geonames ?? "none"})` : x.by === "ascii" ? "GeoNames' ASCII name, as the local name is not in Latin script, for review" : "GeoNames' English name of the town, for review"}`,
      ),
      ...p.adminWords.map((x) => `  - administrative word left in "${x.name}" (${x.ref})`),
      ...p.aliasesMisleading.map(
        (x) =>
          `  - alias "${x.name}" (${x.ref}) left out: a town of that name lies in another municipality (${x.elsewhere})`,
      ),
      ...c.aliasesAdded.map((a) => `  - aliases of ${a.place}: ${a.names.join(", ")}`),
      ...p.aliasCollisions.map(
        (x) => `  - alias "${x.name}" (${x.ref}) left out: it is the taxonomy term "${x.term}"`,
      ),
      ...taxonomy.map((l) => `  - place left out: ${l.name} (${l.ref}): ${l.reason}`),
      ...c.sameLabel.map((x) => `  - same label "${x.label}": ${x.places.join(", ")}`),
      `- Existing places of another source with a new place's label: ${c.existing.length}.`,
      ...c.existing.map(
        (x) =>
          `  - ${x.name} (${x.ref}) and "${x.place}": ${x.decision === "use" ? "uses the existing place (not loaded)" : x.decision === "distinct" ? "declared distinct (loaded)" : "no decision in the manifest's existingPlaces (apply refuses)"}`,
      ),
      `- place_names keys added: ${c.keysAdded}.`,
      ...p.leftOut.map((l) => `- Left out: ${l.name} (${l.ref}): ${l.reason}`),
      ...c.insert.map((x) => `- New: ${x}`),
      ...c.update.map((x) => `- Changed: ${x}`),
      ...c.notInExtract.map((x) => `- Not in this extract (kept): ${x}`),
    )
  }
  if (Object.keys(r.growth).length)
    lines.push(
      "",
      "## Database growth",
      "",
      ...Object.entries(r.growth).map(([k, v]) => `- ${k}: ${v} bytes`),
    )
  return `${lines.join("\n")}\n`
}

/** What a plan comes to: per country the places new, changed, unchanged and left out, and the refusals. */
export function planCounts(r: LoadReport) {
  return {
    refused: r.refused.length,
    countries: Object.fromEntries(
      Object.entries(r.countries)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([code, c]) => [
          code,
          {
            new: c.insert.length,
            changed: c.update.length,
            unchanged: c.unchanged,
            leftOut: c.plan.leftOut.length,
          },
        ]),
    ),
  }
}

/** Whether two reports plan the same counts, and neither refused anything (the production load's gate). */
export const samePlan = (a: LoadReport, b: LoadReport) =>
  a.refused.length === 0 &&
  b.refused.length === 0 &&
  JSON.stringify(planCounts(a)) === JSON.stringify(planCounts(b))

/**
 * Takes `name` and its value out of `args`. A flag without a value, or followed by another flag, throws: it would
 * otherwise swallow the next argument (a country, or the flag after it).
 */
export function takeFlag(args: string[], name: string): string | undefined {
  const at = args.indexOf(name)
  if (at < 0) return undefined
  const value = args[at + 1]
  if (value === undefined || value.startsWith("--")) throw new Error(`${name} needs a value.`)
  args.splice(at, 2)
  return value
}

/** The files a report.json lists (--expect-checksums); anything else is not a report of this loader. */
function readExpected(path: string): Expected {
  const files = (JSON.parse(readFileSync(path, "utf8")) as { files?: unknown }).files
  if (
    !Array.isArray(files) ||
    !files.length ||
    !files.every(
      (f) =>
        typeof f?.path === "string" &&
        typeof f?.sha256 === "string" &&
        /^[0-9a-f]{64}$/.test(f.sha256),
    )
  )
    throw new Error(`${path} is not a gazetteer report.json (files with a path and a sha256).`)
  return files.map(({ path, sha256 }: Expected[number]) => ({ path, sha256 }))
}

// Run as a script, not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const args = process.argv.slice(2).filter((a) => a !== "--")
  const url = process.env.DATABASE_URL_LOADER
  let db: pg.Client | undefined
  try {
    const command = args.shift()
    const manifestPath = takeFlag(args, "--manifest") ?? MANIFEST
    const dir = takeFlag(args, "--dir")
    const out = takeFlag(args, "--out")
    const expectChecksums = takeFlag(args, "--expect-checksums")
    const countries = args.map((a) => a.toUpperCase())
    if (command === "files") {
      for (const f of filesFor(readManifest(manifestPath), countries))
        console.log([f.url, f.path, f.member ?? ""].join("\t"))
    } else if (
      (command === "dry-run" || command === "apply") &&
      dir &&
      out &&
      countries.every((c) => /^[A-Z]{2}$/.test(c))
    ) {
      const manifest = readManifest(manifestPath)
      if (!url)
        throw new Error(
          "Set DATABASE_URL_LOADER to the loader's connection (gazetteer_loader, docs/GAZETTEER.md).",
        )
      if (manifest.fixture && !isLocal(url))
        throw new Error("Refusing: a fixture extract loads only into a local database.")
      db = new pg.Client({ connectionString: url })
      await db.connect()
      const { report, rollback } = await runLoad(db, {
        manifest,
        dir,
        countries,
        apply: command === "apply",
        expected: expectChecksums ? readExpected(expectChecksums) : undefined,
      })
      mkdirSync(out, { recursive: true })
      writeFileSync(join(out, "report.md"), renderReport(report))
      writeFileSync(join(out, "report.json"), `${JSON.stringify(report, null, 2)}\n`)
      if (rollback) writeFileSync(join(out, "rollback.json"), `${JSON.stringify(rollback)}\n`)
      console.log(
        report.refused.length
          ? `Refused, nothing written: see ${join(out, "report.md")}.`
          : `${report.mode === "applied" ? "Applied" : "Dry run, nothing written"}: ${join(out, "report.md")}${rollback ? `, rollback in ${join(out, "rollback.json")}` : ""}.`,
      )
      if (report.refused.length) process.exitCode = 1
    } else if (command === "credits" && countries.every((c) => /^[A-Z]{2}$/.test(c))) {
      const problems = manifestCreditProblems(
        readManifest(manifestPath),
        countries,
        readFileSync(METHODOLOGY_PAGE, "utf8"),
      )
      if (problems.length) {
        console.error(
          `Not credited on ${METHODOLOGY_PAGE}, nothing may load:\n- ${problems.join("\n- ")}`,
        )
        process.exitCode = 1
      } else
        console.log(`Every source ${countries.join(" ")} uses is credited on ${METHODOLOGY_PAGE}.`)
    } else if (command === "compare" && args.length === 2) {
      const [reviewed, now] = args.map((p) => JSON.parse(readFileSync(p!, "utf8")) as LoadReport)
      console.log(`Reviewed dry run: ${JSON.stringify(planCounts(reviewed!))}`)
      console.log(`This dry run:     ${JSON.stringify(planCounts(now!))}`)
      if (!samePlan(reviewed!, now!)) {
        console.error("The plans differ, or one refused something: nothing is applied.")
        process.exitCode = 1
      }
    } else if (command === "rollback" && args[0]) {
      if (!url)
        throw new Error("Set DATABASE_URL_LOADER to the loader's connection (gazetteer_loader).")
      db = new pg.Client({ connectionString: url })
      await db.connect()
      await rollbackLoad(db, JSON.parse(readFileSync(args[0], "utf8")) as Rollback)
      console.log("Rolled back.")
    } else {
      console.error(
        "Usage: pnpm gazetteer files <CC>... | dry-run|apply --dir <dir> --out <dir> [--manifest <file>] [--expect-checksums <report.json>] <CC>... | compare <reviewed report.json> <new report.json> | credits [--manifest <file>] <CC>... | rollback <rollback.json>",
      )
      process.exitCode = 1
    }
  } catch (error) {
    console.error(
      error instanceof Error ? redact(error.message, url, "DATABASE_URL_LOADER") : "Failed.",
    )
    process.exitCode = 1
  } finally {
    await db?.end()
  }
}
