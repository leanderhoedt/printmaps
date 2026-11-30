// `pnpm content:sync` (ticket 03, ADR-0004, FR-037). content/taxonomy/*.yaml is the source of truth: this script
// writes it to taxonomy_groups and taxonomy_terms with the service role. A second run reports no change. It writes
// nothing and fails on: a missing, empty, unknown or unparsable file; an unknown or missing key; a wrong type; a group
// of another kind; a duplicate id; a changed kind; a term or group in the database that is gone from content/ (ids are
// permanent: set `active: false` instead); a label or alias that is also a place name in the gazetteer (FR-037,
// FR-054.4: search could not tell them apart); and an active term without an approved definition. In demo mode
// (DEMO_MODE=true) such a draft term goes live for the labelled demo instead, with a warning, and demo mode only ever
// writes to a local database (D-035). A database error between the two writes leaves the groups written; a rerun
// completes the sync.
import { readdirSync, readFileSync, realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"
import pg from "pg"
import { parse } from "yaml"

import type { Enum } from "../lib/db/types.ts"
import { isLocal, targetHost } from "../lib/demo-mode.ts"
import { normalize } from "../lib/places.ts"
import { isStagingTestTerm, STAGING_TEST_TERM_PREFIX } from "../lib/staging-test.ts"

type Kind = Enum<"taxonomy_kind">
type Group = { id: string; kind: Kind; label: string }
type Term = Group & {
  definition: string
  aliases_nl: string[]
  aliases_fr: string[]
  reviewed_aliases: string[]
  sort: number
  active: boolean
  group_id: string | null
}

export const CONTENT_DIR = "content/taxonomy"
const TERM_FILES: Record<string, Kind> = {
  "processes.yaml": "process",
  "products.yaml": "product",
  "finishing.yaml": "finishing",
  "client-types.yaml": "client_type", // who a shop accepts work from, not a capability (ticket 62)
}
const FILES = ["groups.yaml", ...Object.keys(TERM_FILES)]

// Each key: what it must be, how to check it, and whether it may be left out.
type Rule = { expected: string; ok: (value: unknown) => boolean; optional?: boolean }
const isText = (v: unknown) => typeof v === "string" && v.trim() !== ""
const isId = (v: unknown) => typeof v === "string" && /^[a-z0-9_]+$/.test(v)
const isDate = (v: unknown) =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().startsWith(v)
const GROUP_RULES: Record<string, Rule> = {
  id: { expected: "an id (a-z, 0-9, _)", ok: isId },
  label: { expected: "text", ok: isText },
  kind: {
    expected: "process, product, finishing or client_type",
    ok: (v) => Object.values(TERM_FILES).includes(v as Kind),
  },
}
/** null, or who signed something off and when: { by, date }. */
const isSignOff = (v: unknown) => {
  if (v === null) return true
  const a = v as Record<string, unknown>
  return typeof v === "object" && Object.keys(a).length === 2 && isText(a.by) && isDate(a.date)
}
/**
 * An alias review: one sign-off or a flat list of them (one per reviewer), each naming the `nl` and `fr` aliases it
 * checked, so an alias added later is never covered by an earlier review. A list is non-empty and has no repeats.
 */
type AliasReview = { by: string; date: string; nl?: string[]; fr?: string[] }
const isAliasList = (list: unknown) =>
  list === undefined ||
  (Array.isArray(list) &&
    list.length > 0 &&
    list.every(isText) &&
    new Set(list).size === list.length)
const isOneReview = (v: unknown) => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false
  const { by, date, nl, fr, ...rest } = v as AliasReview
  return (
    !Object.keys(rest).length &&
    isSignOff({ by, date }) &&
    (nl !== undefined || fr !== undefined) &&
    isAliasList(nl) &&
    isAliasList(fr)
  )
}
const isAliasReview = (v: unknown) =>
  v === null || (Array.isArray(v) ? v.length > 0 && v.every(isOneReview) : isOneReview(v))
const TERM_RULES: Record<string, Rule> = {
  id: { expected: "an id (a-z, 0-9, _)", ok: isId },
  label: { expected: "text", ok: isText },
  group: { expected: "a group id", ok: isId, optional: true },
  definition: { expected: "text", ok: isText },
  aliases: {
    expected: "{ nl: [...], fr: [...] }",
    ok: (v) =>
      typeof v === "object" &&
      v !== null &&
      Object.entries(v).every(
        ([k, a]) => ["nl", "fr"].includes(k) && Array.isArray(a) && a.every(isText),
      ),
  },
  sort: {
    expected: "a whole number from 0",
    ok: (v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 2 ** 31,
  },
  active: { expected: "true or false", ok: (v) => typeof v === "boolean" },
  approved: { expected: "null or { by: <editor>, date: <YYYY-MM-DD> }", ok: (v) => isSignOff(v) },
  // Q6 (D-062): an NL or FR alias reaches search once a native print-trade reviewer has checked it, one by one: each
  // sign-off lists the aliases it checked. Absent or null: the aliases are stored (ticket 92's business-word guard reads
  // them, D-059) but search leaves them out.
  aliases_reviewed: {
    expected:
      "null, { by: <reviewer>, date: <YYYY-MM-DD>, nl: [...], fr: [...] } (at least one list), or a list of these",
    ok: isAliasReview,
    optional: true,
  },
}

/** Checks one entry against its rules; returns it only when it is a mapping, so later checks can read its keys. */
function check(where: string, entry: unknown, rules: Record<string, Rule>, problems: string[]) {
  if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
    problems.push(`${where}: must be a mapping of keys`)
    return null
  }
  const record = entry as Record<string, unknown>
  for (const key of Object.keys(record))
    if (!Object.hasOwn(rules, key)) problems.push(`${where}: unknown key "${key}"`)
  for (const [key, { expected, ok, optional }] of Object.entries(rules)) {
    if (record[key] === undefined) {
      if (!optional) problems.push(`${where}: missing key "${key}"`)
    } else if (!ok(record[key])) problems.push(`${where}: "${key}" must be ${expected}`)
  }
  return record
}

/** Reads and checks the YAML sources (file name → text). Returns the rows to store, or throws listing every problem. */
export function readTaxonomy(sources: Record<string, string>, { demo }: { demo: boolean }) {
  const problems: string[] = []
  for (const file of Object.keys(sources))
    if (!FILES.includes(file)) problems.push(`${file}: unknown file`)
  const entries = (file: string): unknown[] => {
    if (!(file in sources)) {
      problems.push(`${file}: missing`)
      return []
    }
    try {
      const value: unknown = parse(sources[file]!)
      if (Array.isArray(value) && value.length > 0) return value
      problems.push(`${file}: must be a non-empty list`)
    } catch (error) {
      problems.push(`${file}: ${error instanceof Error ? error.message : String(error)}`)
    }
    return []
  }

  const groups: Group[] = entries("groups.yaml").flatMap((g, i) => {
    const record = check(`groups.yaml, entry ${i + 1}`, g, GROUP_RULES, problems)
    return record
      ? [{ id: String(record.id), kind: record.kind as Kind, label: String(record.label) }]
      : []
  })
  const draftsActivated: string[] = []
  const terms: Term[] = Object.entries(TERM_FILES).flatMap(([file, kind]) =>
    entries(file).flatMap((t, i) => {
      const record = check(`${file}, entry ${i + 1}`, t, TERM_RULES, problems)
      if (!record) return []
      const where = `${file}, entry ${i + 1} (${String(record.id)})`
      // Reserved for the synthetic staging test terms (db/staging-test.sql), which this sync leaves alone.
      if (isStagingTestTerm(String(record.id)))
        problems.push(
          `${where}: ids starting with ${STAGING_TEST_TERM_PREFIX} are reserved for staging test data`,
        )
      if (
        record.group !== undefined &&
        !groups.some((g) => g.id === record.group && g.kind === kind)
      )
        problems.push(
          `${where}: group "${String(record.group)}" is not a ${kind} group in groups.yaml`,
        )
      if (record.active === true && record.approved === null) {
        if (demo) draftsActivated.push(String(record.id))
        else
          problems.push(
            `${where}: active, but its definition is not approved (approve it, or set active: false)`,
          )
      }
      const aliases = (record.aliases ?? {}) as { nl?: string[]; fr?: string[] }
      // A malformed review is already a problem above; only a valid one is read. Per language: an NL review never
      // covers the same word among the FR aliases.
      const reviews = isAliasReview(record.aliases_reviewed ?? null)
        ? ([record.aliases_reviewed ?? []].flat() as AliasReview[])
        : []
      const reviewed = new Set<string>()
      for (const review of reviews)
        for (const lang of ["nl", "fr"] as const) {
          for (const alias of review[lang] ?? []) {
            if (!(aliases[lang] ?? []).includes(alias))
              problems.push(
                `${where}: "${alias}" is reviewed but is not one of its ${lang.toUpperCase()} aliases`,
              )
            else reviewed.add(`${lang}:${alias}`)
          }
        }
      const searched = (lang: "nl" | "fr") =>
        (aliases[lang] ?? []).filter((a) => reviewed.has(`${lang}:${a}`))
      return [
        {
          id: String(record.id),
          kind,
          label: String(record.label),
          definition: String(record.definition),
          aliases_nl: aliases.nl ?? [],
          aliases_fr: aliases.fr ?? [],
          reviewed_aliases: [...new Set([...searched("nl"), ...searched("fr")])],
          sort: Number(record.sort),
          active: record.active === true,
          group_id: (record.group as string | undefined) ?? null,
        },
      ]
    }),
  )
  for (const [what, ids] of [
    ["term", terms.map((t) => t.id)],
    ["group", groups.map((g) => g.id)],
  ] as const)
    for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i)))
      problems.push(`duplicate ${what} id "${id}"`)
  // Search reads a label or alias as one term (ticket 19), so two terms never share one.
  const named = new Map<string, string>()
  for (const t of terms)
    for (const name of [t.label, ...t.aliases_nl, ...t.aliases_fr]) {
      const other = named.get(normalize(name))
      if (other && other !== t.id)
        problems.push(`term "${t.id}": "${name}" is also a name of the term "${other}"`)
      else named.set(normalize(name), t.id)
    }

  if (problems.length) throw new Error(`content/taxonomy is not valid:\n- ${problems.join("\n- ")}`)
  return { groups, terms, draftsActivated }
}

export type SyncReport = {
  added: string[]
  changed: string[]
  unchanged: number
  draftsActivated: string[]
}

/** Compares the stored rows with the wanted ones: the rows to write, or the problems that stop the sync. */
function plan<Row extends { id: string; kind: Kind }>(what: string, stored: Row[], wanted: Row[]) {
  const problems: string[] = []
  const byId = new Map(stored.map((row) => [row.id, row]))
  for (const row of stored)
    if (!wanted.some((w) => w.id === row.id))
      problems.push(
        `${what} "${row.id}" is in the database but not in content/taxonomy: ids are permanent, set active: false instead`,
      )
  const same = (a: Row, b: Row) =>
    JSON.stringify(a, Object.keys(b).sort()) === JSON.stringify(b, Object.keys(b).sort())
  const added = wanted.filter((row) => !byId.has(row.id))
  const changed = wanted.filter((row) => byId.has(row.id) && !same(byId.get(row.id)!, row))
  for (const row of changed)
    if (byId.get(row.id)!.kind !== row.kind)
      problems.push(
        `${what} "${row.id}" changes kind from ${byId.get(row.id)!.kind} to ${row.kind}`,
      )
  return { problems, added, changed, unchanged: wanted.length - added.length - changed.length }
}

/**
 * Every name search could confuse with a place, by group or term: labels and every alias, reviewed or not (one that
 * reaches search later must not collide either). content:sync and the gazetteer loader (ticket 04) check the same set.
 */
export const taxonomyNames = ({
  groups,
  terms,
}: Pick<ReturnType<typeof readTaxonomy>, "groups" | "terms">) => [
  ...groups.map((g) => ["group", g.id, [g.label]] as const),
  ...terms.map((t) => ["term", t.id, [t.label, ...t.aliases_nl, ...t.aliases_fr]] as const),
]

/** Brings taxonomy_groups and taxonomy_terms in line with the sources; writes only rows that differ. */
export async function syncTaxonomy(
  db: pg.Pool | pg.Client,
  sources: Record<string, string>,
  options: { demo: boolean },
): Promise<SyncReport> {
  const { groups, terms, draftsActivated } = readTaxonomy(sources, options)
  const named = taxonomyNames({ groups, terms })
  const [storedGroups, storedTerms, places] = await Promise.all([
    db.query("select id, kind, label from public.taxonomy_groups"),
    db.query(`select id, kind, label, definition, aliases_nl, aliases_fr, reviewed_aliases, sort, active, group_id
              from public.taxonomy_terms`),
    // The places a name is also a name of, folded as search folds it (place_names, migration 0050), by index.
    db.query<{ name: string; slug: string }>(
      `select t.name, min(p.slug collate "C") as slug
       from unnest($1::text[]) as t(name)
       join public.place_names n on n.key = public.place_key(t.name)
       join public.places p on p.id = n.place_id
       group by t.name`,
      [[...new Set(named.flatMap(([, , names]) => names))]],
    ),
  ]).catch((error: Error) => {
    throw new Error(`Reading the taxonomy or the places failed: ${error.message}`)
  })
  const groupPlan = plan("group", storedGroups.rows, groups)
  // The staging test terms are not content: they stay as the staging seed wrote them (STAGING-CONFIG §7).
  const termPlan = plan(
    "term",
    storedTerms.rows.filter((row) => !isStagingTestTerm(row.id)),
    terms,
  )
  const problems = [...groupPlan.problems, ...termPlan.problems]
  const placeOf = new Map(places.rows.map((p) => [p.name, p.slug]))
  for (const [what, id, names] of named)
    for (const name of names)
      if (placeOf.has(name))
        problems.push(
          `${what} "${id}": "${name}" is also a name of the place "${placeOf.get(name)}", so search could not tell them apart`,
        )
  if (problems.length)
    throw new Error(`content/taxonomy does not match the database:\n- ${problems.join("\n- ")}`)

  // Groups first (terms reference them), all in one transaction.
  const groupWrites = [...groupPlan.added, ...groupPlan.changed]
  const termWrites = [...termPlan.added, ...termPlan.changed]
  if (groupWrites.length || termWrites.length) {
    await db.query("begin")
    try {
      for (const g of groupWrites)
        await db.query(
          `insert into public.taxonomy_groups (id, kind, label) values ($1, $2, $3)
           on conflict (id) do update set kind = excluded.kind, label = excluded.label`,
          [g.id, g.kind, g.label],
        )
      for (const t of termWrites)
        await db.query(
          `insert into public.taxonomy_terms (id, kind, label, definition, aliases_nl, aliases_fr, reviewed_aliases,
                                              sort, active, group_id)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           on conflict (id) do update set kind = excluded.kind, label = excluded.label,
             definition = excluded.definition, aliases_nl = excluded.aliases_nl, aliases_fr = excluded.aliases_fr,
             reviewed_aliases = excluded.reviewed_aliases, sort = excluded.sort, active = excluded.active,
             group_id = excluded.group_id`,
          [
            t.id,
            t.kind,
            t.label,
            t.definition,
            t.aliases_nl,
            t.aliases_fr,
            t.reviewed_aliases,
            t.sort,
            t.active,
            t.group_id,
          ],
        )
      await db.query("commit")
    } catch (error) {
      await db.query("rollback")
      throw new Error(
        `Writing the taxonomy failed: ${error instanceof Error ? error.message : error}`,
      )
    }
  }
  const names = (what: string, rows: { id: string }[]) => rows.map((r) => `${what} ${r.id}`)
  return {
    added: [...names("group", groupPlan.added), ...names("term", termPlan.added)],
    changed: [...names("group", groupPlan.changed), ...names("term", termPlan.changed)],
    unchanged: groupPlan.unchanged + termPlan.unchanged,
    draftsActivated,
  }
}

/** Reads every YAML file in a content directory: file name → text. */
export const readContentDir = (dir = CONTENT_DIR) =>
  Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith(".yaml"))
      .map((f) => [f, readFileSync(`${dir}/${f}`, "utf8")]),
  )

/**
 * The CLI's connection and mode. Demo mode writes drafts live, so it only ever targets a local database (D-035), or a
 * hosted development branch whose host the caller names (`--demo-on <host>`, ticket 88).
 */
export function syncTarget(env: Record<string, string | undefined>, confirmedHost?: string) {
  // The migration owner's connection: the taxonomy is part of a release, like a migration (ADR-0004, ADR-0008).
  const url = env.DATABASE_URL_ADMIN
  if (!url) throw new Error("Set DATABASE_URL_ADMIN (local: pnpm db:env).")
  const demo = env.DEMO_MODE === "true"
  const host = targetHost(url)
  if (demo && !isLocal(url) && !(host && host === confirmedHost))
    throw new Error(
      `DEMO_MODE=true syncs draft definitions live, so it only writes to a local database, not ${host ?? "that URL"} (a development branch: --demo-on ${host ?? "<its host>"}).`,
    )
  return { url, demo }
}

// Run as a script (`pnpm content:sync`), not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  try {
    const flag = process.argv.indexOf("--demo-on")
    const { url, demo } = syncTarget(process.env, flag > 0 ? process.argv[flag + 1] : undefined)
    const db = new pg.Client({ connectionString: url })
    await db.connect()
    const report = await syncTaxonomy(db, readContentDir(), { demo }).finally(() => db.end())
    if (report.draftsActivated.length)
      console.warn(
        `Demo mode: draft definitions are live for the labelled demo: ${report.draftsActivated.join(", ")}`,
      )
    const changes = [
      ...report.added.map((r) => `added ${r}`),
      ...report.changed.map((r) => `changed ${r}`),
    ]
    console.log(
      changes.length
        ? changes.join("\n")
        : `No change (${report.unchanged} rows already up to date).`,
    )
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
