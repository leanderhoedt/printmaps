// `pnpm gazetteer` (geo-expansion ticket 04, ADR-0012 §3–§5, D-084 §3–§5, docs/GAZETTEER.md "Update procedure"): the
// gazetteer loader. It connects as the least-privileged gazetteer_loader role (DATABASE_URL_LOADER, migration 0052),
// never as the owner, and:
//   pnpm gazetteer files [--manifest <file>] <CC>...      the files to download (url, path, zip member), for the
//                                                          GitHub workflow; nothing is downloaded here
//   pnpm gazetteer dry-run --dir <dir> --out <dir> [--manifest <file>] <CC>...
//   pnpm gazetteer apply   --dir <dir> --out <dir> [--manifest <file>] <CC>...
//   pnpm gazetteer rollback <out dir>/rollback.json
// Before any write it checks every source's licence and attribution (fail closed), every file's pinned checksum (a
// changed one fails the run; apply needs every file pinned) and that each country has its countries row. A dry run is
// the whole load in one transaction that is rolled back; apply commits the same transaction. The report (report.md,
// report.json) holds no data beyond counts and names and no credential; apply also writes rollback.json, the rows it
// replaced, for `pnpm gazetteer rollback`. Downloads run on GitHub's network only (.github/workflows/gazetteer.yml).
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { fileURLToPath } from "node:url"
import pg from "pg"

import { isLocal } from "../../lib/demo-mode.ts"
import { normalize } from "../../lib/places.ts"
import { readContentDir, readTaxonomy, taxonomyNames } from "../content-sync.ts"
import {
  assignSlugs,
  checksumState,
  landAreaRows,
  planCountry,
  sha256,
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
const MARK = "gazetteer loader" // sources.acquisition_method of the loader's own rows (migration 0052)
const TOLERANCE_M = 2000 // shop_place_check's border tolerance (migration 0049, docs/GAZETTEER.md)
const BYTES_PER_KEY = 208 // place_names, measured by ticket 02 (docs/review/evidence/geo-02-place-lookup)

type Client = pg.Client | pg.PoolClient
type Row = Record<string, unknown>
export type FileState = {
  path: string
  source: string
  bytes: number
  sha256: string
  state: string
}
export type Rollback = {
  at: string
  countries: string[]
  sources: string[]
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
  border: { inside: number; near: { ref: string; name: string; metres: number }[] }
  points: { seat: number; municipality: number }
  aliases: number
  postalCodes: number
  withoutPostal: number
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

/** Reads each file the countries need from `dir` and checks it against its pinned checksum. */
export function verifyFiles(manifest: Manifest, dir: string, countries: string[]) {
  const files: FileState[] = []
  const texts = new Map<string, string>()
  for (const f of filesFor(manifest, countries)) {
    const at = join(dir, f.path)
    if (!existsSync(at)) throw new Error(`${f.path} is missing in ${dir}.`)
    const bytes = readFileSync(at)
    const state = checksumState(bytes, f.checksum)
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
          .prepare(`select name from pragma_table_info(?)`)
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
  "source_id",
] as const
const RECORD = `id uuid, slug text, country text, source_ref text, name_en text, name_nl text, name_fr text,
  name_de text, official_names jsonb, aliases text[], municipality text, region text, region_code text, province text,
  postal_codes text[], population bigint, land_area_km2 numeric, source_id uuid, lng float8, lat float8`
const point =
  "extensions.st_setsrid(extensions.st_makepoint(r.lng, r.lat), 4326)::extensions.geography"

/**
 * One load: every country's plan, written in one transaction (rolled back for a dry run, committed for apply). Throws,
 * writing nothing, when a source fails its licence check, a file its checksum, or the role is not the loader's.
 */
export async function runLoad(
  db: Client,
  options: {
    manifest: Manifest
    dir: string
    countries: string[]
    apply: boolean
    taxonomy?: Map<string, string>
    now?: Date
  },
): Promise<{ report: LoadReport; rollback: Rollback | null }> {
  const { manifest, countries, apply } = options
  const problems = sourceProblems(manifest)
  if (problems.length)
    throw new Error(`The sources are not approved for loading:\n- ${problems.join("\n- ")}`)
  const unknown = countries.filter((c) => !manifest.countries[c])
  if (unknown.length || !countries.length)
    throw new Error(
      `No country config in the manifest for: ${unknown.join(", ") || "(none given)"}.`,
    )
  const { rows: who } = await db.query<{ role: string }>("select current_user as role")
  if (who[0]?.role !== LOADER_ROLE)
    throw new Error(`Connect as ${LOADER_ROLE} (DATABASE_URL_LOADER), not as ${who[0]?.role}.`)
  const { files, read } = verifyFiles(manifest, options.dir, countries)
  const changed = files.filter((f) => f.state === "changed")
  if (changed.length)
    throw new Error(
      `Checksum changed: ${changed.map((f) => `${f.path} (now sha256:${f.sha256})`).join(", ")}.`,
    )
  if (apply && files.some((f) => f.state === "unpinned"))
    throw new Error(
      "Pin every file's checksum in the manifest (from a reviewed dry run) before applying.",
    )

  const at = (options.now ?? new Date()).toISOString()
  const report: LoadReport = {
    mode: apply ? "applied" : "dry run",
    at,
    fixture: manifest.fixture,
    files,
    sources: [],
    refused: [],
    countries: {},
    growth: {},
  }
  const { rows: rules } = await db.query<CountryRule>(
    `select code, name_en, postal_check, postal_pattern, postal_key from public.countries where code = any($1)`,
    [countries],
  )
  const taxonomy = options.taxonomy ?? taxonomyKeys()
  const plans: CountryPlan[] = []
  for (const code of countries) {
    const rule = rules.find((r) => r.code === code)
    if (!rule) {
      report.refused.push(
        `${code}: no countries row; its wave ticket creates it (closed) before a load`,
      )
      continue
    }
    const config = manifest.countries[code]!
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
  if (report.refused.length) return { report, rollback: null }

  const rollback: Rollback = { at, countries, sources: [], coverage: [], inserted: [], updated: [] }
  await db.query("begin")
  try {
    await db.query("select pg_advisory_xact_lock(hashtext('public.gazetteer_load'))")
    const sizes = async () =>
      (
        await db.query<{ name: string; bytes: string }>(
          `select r as name, pg_total_relation_size(('public.' || r)::regclass)::text as bytes
           from unnest(array['places', 'place_names', 'coverage_areas']) r`,
        )
      ).rows
    const before = await sizes()

    // The sources rows, one per source and version: a second identical load finds them again.
    const sourceIds = new Map<string, string>()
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
      const version = `${s.version}; files sha256 ${digest.slice(0, 16)}`
      const found = await db.query<{ id: string }>(
        "select id from public.sources where name = $1 and version = $2",
        [s.name, version],
      )
      let id = found.rows[0]?.id
      if (!id) {
        const added = await db.query<{ id: string }>(
          `insert into public.sources (source_type, name, origin_url, license, attribution, version, acquisition_method)
           values ('other', $1, $2, $3, $4, $5, $6) returning id`,
          [s.name, s.originUrl, s.license, s.attribution, version, MARK],
        )
        id = added.rows[0]!.id
        rollback.sources.push(id)
      }
      sourceIds.set(key, id)
      report.sources.push({
        key,
        name: s.name,
        license: s.license,
        version,
        attribution: s.attribution,
        row: found.rows.length ? "reused" : "inserted",
      })
    }

    // Each country's polygon: kept if it has one, else Natural Earth's (exactly one feature, checked in the plan).
    const { rows: covered } = await db.query<{ country: string }>(
      "select country from public.coverage_areas where country = any($1)",
      [countries],
    )
    for (const plan of plans) {
      const kept = covered.some((c) => c.country === plan.country)
      if (!kept) {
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
      }
      const { places, boundary, ...rest } = plan
      report.countries[plan.country] = {
        plan: { ...rest, boundary: boundary && { name: boundary.name, bbox: boundary.bbox } },
        polygon: kept ? "kept" : "inserted",
        insert: [],
        update: [],
        unchanged: 0,
        notInExtract: [],
        border: { inside: 0, near: [] },
        points: {
          seat: places.filter((p) => p.point === "seat").length,
          municipality: places.filter((p) => p.point === "municipality").length,
        },
        aliases: places.reduce((n, p) => n + p.aliases.length, 0),
        postalCodes: new Set(places.flatMap((p) => p.postal_codes)).size,
        withoutPostal: places.filter((p) => !p.postal_codes.length).length,
        keysAdded: 0,
      }
    }

    // The border measurement (ADR-0012 §4): each reference point inside its polygon, within the tolerance (loaded,
    // listed for review) or beyond it (left out, with the swapped case named).
    const all = plans.flatMap((plan) => plan.places.map((p) => ({ ...p, country: plan.country })))
    const { rows: border } = await db.query<{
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
       from (select i, country,
                    extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography as p,
                    lng, lat
             from unnest($1::text[], $2::float8[], $3::float8[]) with ordinality as u(country, lng, lat, i)) t
       join public.coverage_areas c on c.country = t.country order by t.i`,
      [all.map((p) => p.country), all.map((p) => p.lng), all.map((p) => p.lat), TOLERANCE_M],
    )
    const loadable: (PlannedPlace & { country: string })[] = []
    for (const b of border) {
      const p = all[b.i - 1]!
      const c = report.countries[p.country]!
      if (b.inside) c.border.inside++
      else if (b.near) c.border.near.push({ ref: p.source_ref, name: p.name_en, metres: b.metres })
      else {
        c.plan.leftOut.push({
          ref: p.source_ref,
          name: p.name_en,
          reason: b.swapped
            ? "reference point looks swapped (latitude and longitude)"
            : `reference point ${(b.metres / 1000).toFixed(1)} km outside ${p.country}'s polygon (tolerance 2 km)`,
        })
        continue
      }
      loadable.push(p)
    }

    // The loader's places in these countries, by source_ref: a reload updates them and never writes their slug.
    const placesSource = new Set(
      countries.map((c) => sourceOf(manifest, manifest.countries[c]!.places)!),
    )
    const family = [...placesSource].map((key) => manifest.sources[key]!.name)
    const { rows: existing } = await db.query<
      Row & { id: string; source_ref: string; country: string; lng: number; lat: number }
    >(
      `select p.id, p.slug, p.country, p.source_ref, ${COLUMNS.map((c) => `p.${c}`).join(", ")},
              extensions.st_x(p.reference_point::extensions.geometry) as lng,
              extensions.st_y(p.reference_point::extensions.geometry) as lat
       from public.places p join public.sources s on s.id = p.source_id
       where s.name = any($1) and p.country = any($2)`,
      [family, countries],
    )
    const byRef = new Map(existing.map((e) => [`${e.country}:${e.source_ref}`, e]))
    const { rows: slugRows } = await db.query<{ slug: string }>("select slug from public.places")
    const fresh = loadable.filter((p) => !byRef.has(`${p.country}:${p.source_ref}`))
    const slugs = assignSlugs(fresh, new Set(slugRows.map((r) => r.slug)))

    const record = (p: PlannedPlace & { country: string }, extra: Row): Row => ({
      country: p.country,
      source_ref: p.source_ref,
      name_en: p.name_en,
      name_nl: p.name_nl,
      name_fr: p.name_fr,
      name_de: p.name_de,
      official_names: p.official_names,
      aliases: p.aliases,
      municipality: p.municipality,
      region: p.region,
      region_code: p.region_code,
      province: p.province,
      postal_codes: p.postal_codes,
      population: p.population,
      land_area_km2: p.land_area_km2,
      source_id: sourceIds.get(sourceOf(manifest, manifest.countries[p.country]!.places)!),
      lng: p.lng,
      lat: p.lat,
      ...extra,
    })
    const inserts: Row[] = []
    const updates: Row[] = []
    const seen = new Set<string>()
    for (const p of loadable) {
      const c = report.countries[p.country]!
      const e = byRef.get(`${p.country}:${p.source_ref}`)
      if (!e) {
        inserts.push(record(p, { slug: slugs.get(p.source_ref) }))
        c.insert.push(`${slugs.get(p.source_ref)} (${p.name_en})`)
        c.keysAdded += new Set(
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
        continue
      }
      seen.add(e.id)
      // A code the source no longer lists stays (a shop may use it); an editor reviews the report.
      const next = record(p, {
        id: e.id,
        postal_codes: [...new Set([...(e.postal_codes as string[]), ...p.postal_codes])].sort(),
      })
      // The source's version alone is no change: a place keeps the version that last changed it.
      const same =
        COLUMNS.every(
          (col) =>
            col === "source_id" ||
            JSON.stringify(normalizeValue(e[col])) === JSON.stringify(normalizeValue(next[col])),
        ) &&
        Math.abs(e.lng - p.lng) < 1e-7 &&
        Math.abs(e.lat - p.lat) < 1e-7
      if (same) c.unchanged++
      else {
        updates.push(next)
        c.update.push(`${e.slug as string} (${p.name_en})`)
      }
    }
    for (const e of existing)
      if (!seen.has(e.id))
        report.countries[e.country]?.notInExtract.push(
          `${e.slug as string} (${e.name_en as string})`,
        )

    const snapshot = async (ids: string[]) =>
      new Map(
        (
          await db.query<{ id: string; row: Row }>(
            "select p.id, to_jsonb(p) as row from public.places p where p.id = any($1)",
            [ids],
          )
        ).rows.map((r) => [r.id, r.row]),
      )
    const beforeRows = await snapshot(updates.map((u) => u.id as string))
    const insertedIds = inserts.length
      ? (
          await db.query<{ id: string }>(
            `insert into public.places (slug, country, source_ref, ${COLUMNS.join(", ")}, reference_point)
             select r.slug, r.country, r.source_ref, ${COLUMNS.map((c) => `r.${c}`).join(", ")}, ${point}
             from jsonb_to_recordset($1) as r(${RECORD}) returning id`,
            [JSON.stringify(inserts)],
          )
        ).rows.map((r) => r.id)
      : []
    if (updates.length)
      await db.query(
        `update public.places p set ${COLUMNS.map((c) => `${c} = r.${c}`).join(", ")}, reference_point = ${point}
         from jsonb_to_recordset($1) as r(${RECORD}) where p.id = r.id`,
        [JSON.stringify(updates)],
      )
    const afterRows = await snapshot([...insertedIds, ...beforeRows.keys()])
    rollback.inserted = insertedIds.map((id) => ({ id, after: afterRows.get(id)! }))
    rollback.updated = [...beforeRows].map(([id, row]) => ({
      id,
      before: row,
      after: afterRows.get(id)!,
    }))

    const after = await sizes()
    for (const b of before)
      report.growth[b.name] = Number(after.find((a) => a.name === b.name)!.bytes) - Number(b.bytes)
    report.growth.place_names_estimate =
      Object.values(report.countries).reduce((n, c) => n + c.keysAdded, 0) * BYTES_PER_KEY
    await db.query(apply ? "commit" : "rollback")
  } catch (error) {
    await db.query("rollback")
    throw error
  }
  return { report, rollback: apply ? rollback : null }
}

/** Values as both sides of the comparison hold them: numbers as numbers, sorted keys, no undefined. */
function normalizeValue(value: unknown): unknown {
  if (value === undefined || value === null) return null
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) return Number(value)
  if (Array.isArray(value)) return value
  if (typeof value === "object")
    return Object.fromEntries(Object.entries(value as Row).sort(([a], [b]) => a.localeCompare(b)))
  return value
}

/**
 * Undoes one applied load in one transaction: restores the rows it updated, deletes the places, polygons and sources
 * rows it inserted. Refuses, changing nothing, when a row changed after the load (roll back the later load first) or a
 * place it inserted is referenced now (the foreign keys refuse the delete).
 */
export async function rollbackLoad(db: Client, rollback: Rollback) {
  const { rows: who } = await db.query<{ role: string }>("select current_user as role")
  if (who[0]?.role !== LOADER_ROLE)
    throw new Error(`Connect as ${LOADER_ROLE} (DATABASE_URL_LOADER), not as ${who[0]?.role}.`)
  await db.query("begin")
  try {
    await db.query("select pg_advisory_xact_lock(hashtext('public.gazetteer_load'))")
    const expected = [...rollback.inserted, ...rollback.updated]
    const { rows } = await db.query<{ id: string; row: Row }>(
      "select p.id, to_jsonb(p) as row from public.places p where p.id = any($1)",
      [expected.map((e) => e.id)],
    )
    const now = new Map(rows.map((r) => [r.id, JSON.stringify(normalizeValue(r.row))]))
    const moved = expected.filter((e) => now.get(e.id) !== JSON.stringify(normalizeValue(e.after)))
    if (moved.length)
      throw new Error(
        `${moved.length} place(s) changed after this load (${moved.map((m) => (m.after.slug as string) ?? m.id).join(", ")}): roll back the later load first.`,
      )
    if (rollback.updated.length)
      await db.query(
        `update public.places p set ${COLUMNS.map((c) => `${c} = r.${c}`).join(", ")}, reference_point = r.reference_point
         from jsonb_populate_recordset(null::public.places, $1) r where p.id = r.id`,
        [JSON.stringify(rollback.updated.map((u) => u.before))],
      )
    try {
      await db.query("delete from public.places where id = any($1)", [
        rollback.inserted.map((i) => i.id),
      ])
    } catch (error) {
      if ((error as { code?: string }).code === "23503")
        throw new Error(
          "A place this load inserted is referenced now (a shop or nomination uses it): nothing was rolled back.",
        )
      throw error
    }
    await db.query(
      "delete from public.coverage_areas where country = any($1) and source_id = any($2)",
      [rollback.coverage, rollback.sources],
    )
    await db.query("delete from public.sources where id = any($1)", [rollback.sources])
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
    lines.push(
      "",
      `## ${code}`,
      "",
      `- Polygon: ${p.boundary?.name ?? "none"} (bbox ${p.boundary?.bbox.map((n) => n.toFixed(3)).join(", ") ?? "-"}), ${c.polygon}.`,
      `- Places: ${c.insert.length} new, ${c.update.length} changed, ${c.unchanged} unchanged, ${p.leftOut.length} left out, ${c.notInExtract.length} in the database but not in this extract (kept).`,
      `- Reference points: ${c.points.seat} from the seat, ${c.points.municipality} from the municipality's own point.`,
      `- Border (2 km tolerance): ${c.border.inside} inside the polygon, ${c.border.near.length} outside but within the tolerance, ${p.leftOut.filter((l) => l.reason.includes("outside") || l.reason.includes("swapped")).length} beyond it (left out).`,
      ...c.border.near.map(
        (n) => `  - within the tolerance, for review: ${n.name} (${n.ref}), ${n.metres} m outside`,
      ),
      `- Postal codes: ${c.postalCodes} distinct codes by key; ${c.withoutPostal} places without one; ${p.postalUnmatched} postal rows matched no municipality; ${p.postalRefused.length} refused by ${code}'s rule.`,
      ...p.postalRefused.map((x) => `  - refused: ${x.code} (${x.reason})`),
      `- Names: ${c.aliases} aliases; ${p.aliasCollisions.length} left out as taxonomy collisions; ${p.sameLabel.length} labels shared by several places.`,
      ...p.aliasCollisions.map(
        (x) => `  - alias "${x.name}" (${x.ref}) is also the taxonomy term "${x.term}"`,
      ),
      ...p.sameLabel.map((x) => `  - same label "${x.label}": ${x.refs.join(", ")}`),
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

// Run as a script, not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const args = process.argv.slice(2).filter((a) => a !== "--")
  const flag = (name: string) => {
    const at = args.indexOf(name)
    if (at < 0) return undefined
    const value = args[at + 1]
    args.splice(at, 2)
    return value
  }
  const command = args.shift()
  const manifestPath = flag("--manifest") ?? MANIFEST
  const dir = flag("--dir")
  const out = flag("--out")
  const url = process.env.DATABASE_URL_LOADER
  const countries = args.map((a) => a.toUpperCase())
  let db: pg.Client | undefined
  try {
    if (command === "files") {
      const manifest = readManifest(manifestPath)
      for (const f of filesFor(manifest, countries))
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
    } else if (command === "rollback" && args[0]) {
      if (!url)
        throw new Error("Set DATABASE_URL_LOADER to the loader's connection (gazetteer_loader).")
      db = new pg.Client({ connectionString: url })
      await db.connect()
      await rollbackLoad(db, JSON.parse(readFileSync(args[0], "utf8")) as Rollback)
      console.log("Rolled back.")
    } else {
      console.error(
        "Usage: pnpm gazetteer files <CC>... | dry-run|apply --dir <dir> --out <dir> [--manifest <file>] <CC>... | rollback <rollback.json>",
      )
      process.exitCode = 1
    }
  } catch (error) {
    // Only the message: a driver error can hold the connection string.
    const message = error instanceof Error ? error.message : "Failed."
    console.error(url ? message.replaceAll(url, "<DATABASE_URL_LOADER>") : message)
    process.exitCode = 1
  } finally {
    await db?.end()
  }
}
