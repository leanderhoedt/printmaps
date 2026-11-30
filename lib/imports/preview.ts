import "server-only"

import { createHash } from "node:crypto"

import type { Account } from "@/lib/claims"
import { listCountries } from "@/lib/countries"
import type { Db } from "@/lib/db/pool"
import type { DuplicateCandidate } from "@/lib/duplicates"
import { withPlaces } from "@/lib/gazetteer"
import { placeLabel } from "@/lib/places"

import {
  IMPORT_FIELDS,
  type FileProblem,
  type ImportField,
  type Mapping,
  type Problem,
  type Warning,
} from "./fields"
import { autoMapping, readFile, readRows, type ImportRow } from "./rows"

/*
 * Ticket 52 (FR-036, FR-054.3, FR-022, D-052, D-059; TEST-SEAMS S10 `previewImport`): the dry run. The file is read by
 * lib/imports/rows.ts; the database answers what only the atlas knows, for staff only (migration 0034 `import_check`):
 * each row's possible duplicates, its postal code and point as a shop write would take them, and the values a candidate
 * listing must never get back (erased on request, a point for a "town only" listing). Ticket 95: and the rows of the
 * same file it may repeat (0036 `import_file_matches`). Nothing is written.
 */
/** Why a row may repeat an earlier row of the same file (0036 `import_file_matches`), and what they disagree on. */
export type FileMatch = {
  n: number
  reasons: ("website_domain" | "normalized_name" | "similar_name" | "proximity")[]
  differs: ImportField[]
}
export type PreviewRow = Pick<ImportRow, "n" | "values" | "problems"> & {
  /** The place the row's value was read as, as suggestions name it: "Bergen, North Holland, Netherlands". */
  resolved: string | null
  /** What the editor reviews; the row is still imported (0049: `review` postal codes, the border tolerance). */
  warnings: Warning[]
  candidates: DuplicateCandidate[]
  fileMatches: FileMatch[]
  /**
   * What the editor sees for a row that may be a duplicate: a hash of its candidates' ids and earlier rows (`seenOf`);
   * a decision carries it, and the approval skips the row if the atlas or the file now shows otherwise.
   */
  seen: string | null
}
export type Preview = {
  headers: string[]
  mapping: Mapping
  /** No row was read: the mapping names no column for the name or the place. */
  missingColumns: boolean
  rows: PreviewRow[]
  /** The file's SHA-256, so an approval (ticket 57) applies only the file that was checked. */
  fileSha256: string
  /** When it was checked (ticket 95): part of the approval's key, so a new check is a new approval. */
  checkedAt: string
}

type Check = {
  n: number
  candidates: DuplicateCandidate[]
  postal_ok: boolean | null
  point_problem: "uncovered" | "swapped" | "outside" | null
  /** Why the postal code is refused, by the country's rule (0049): not the place's, not its format, none in use. */
  postal_problem: keyof typeof POSTAL_PROBLEM | null
  warnings: Warning["code"][]
  /** The place's country as `countries` names it. */
  country_name: string | null
  refused: ({ listing: string } & (
    | { field: "website" | "email" | "phone" | "description" | "postal_code"; reason: "erased" }
    | { field: "point"; reason: "town_only" }
  ))[]
}

/** The message of each refusal of a postal code (0049 shop_place_check). */
const POSTAL_PROBLEM = {
  association: "postal",
  format: "postal_format",
  none: "postal_none",
} as const satisfies Record<string, Problem["code"]>

/**
 * A decision's signature, the same in the preview and the approval (0036 sorts with the C collation, as here): 16 hex
 * digits of a hash, so a form with many possible duplicates stays small.
 */
export const seenOf = (candidates: string[], earlier: number[]) =>
  candidates.length || earlier.length
    ? createHash("sha256")
        .update([...candidates, ...earlier.map((n) => `row:${n}`)].sort().join(","))
        .digest("hex")
        .slice(0, 16)
    : null

/**
 * The fields two rows both give, with different values: what an editor weighs before calling them one business. The
 * place compares as read ("Gent" and "Ghent" are one place), and a country only through it ("NL", "Netherlands").
 */
const differing = (a: ImportRow, b: ImportRow) =>
  IMPORT_FIELDS.filter((f) =>
    f === "place"
      ? a.place !== b.place
      : f !== "country" &&
        a.values[f] &&
        b.values[f] &&
        a.values[f]!.trim().toLowerCase() !== b.values[f]!.trim().toLowerCase(),
  )

/** A row as the database checks it (0034 `import_check`) and creates its listing (0035 `import_apply`). */
export const checkInput = (r: ImportRow) => ({
  n: r.n,
  name: r.values.name ?? null,
  website: r.website,
  place: r.place,
  postal_code: r.values.postal_code ?? null,
  lng: r.point?.[0] ?? null,
  lat: r.point?.[1] ?? null,
  email: r.values.email ?? null,
  phone: r.values.phone ?? null,
  description: r.values.description ?? null,
  capabilities: r.capabilities,
})

/** What a row is read against: the gazetteer (public data, read as the public role) and the active terms, by id. */
export type ImportContext = { publicDb: Db; terms: Map<string, string> }

/**
 * The file's rows and the places they name: the place cells' exact names in one indexed lookup (lookup_places), then
 * the start of a name only for the cells that name no place; a row's `country` restricts its place (ticket 08).
 */
export async function readPlacedRows(
  records: string[][],
  mapping: Mapping,
  { publicDb, terms }: ImportContext,
) {
  const countries = await listCountries(publicDb)
  const { value: rows, place } = await withPlaces(publicDb, (places) =>
    readRows(records, mapping, places, terms, countries),
  )
  return { rows, place }
}

/**
 * Reads a CSV file and checks every row against the atlas. `chosen`: the editor's columns for this header row, or null
 * to read them from the header names. Null when the session is refused.
 */
export async function previewImport(
  db: Db,
  staff: Account,
  bytes: Uint8Array,
  chosen: (headers: string[]) => Mapping | null,
  context: ImportContext,
): Promise<Preview | { problem: FileProblem } | null> {
  const file = readFile(bytes)
  if ("problem" in file) return file
  const headers = file.records[0]!
  const mapping = chosen(headers) ?? autoMapping(headers)
  const fileSha256 = createHash("sha256").update(bytes).digest("hex")
  if (mapping.name === null || mapping.place === null)
    return {
      headers,
      mapping,
      missingColumns: true,
      rows: [],
      fileSha256,
      checkedAt: new Date().toISOString(),
    }
  const { rows, place: placeOf } = await readPlacedRows(file.records, mapping, context)
  // An approval sends the rows the file itself finds nothing wrong with; they are the ones compared with each other.
  const sent = rows.filter((r) => !r.problems.length)
  let checks: Check[]
  let matches: { n: number; matches: Omit<FileMatch, "differs">[] }[]
  try {
    ;[{ rows: checks }, { rows: matches }] = await Promise.all([
      db.query<Check>(
        `select n, candidates, postal_ok, point_problem, refused, postal_problem, warnings, country_name
         from public.import_check($1, $2, $3)`,
        [staff.userId, staff.sessionToken, JSON.stringify(rows.map(checkInput))],
      ),
      db.query<{ n: number; matches: Omit<FileMatch, "differs">[] }>(
        "select n, matches from public.import_file_matches($1, $2, $3)",
        [staff.userId, staff.sessionToken, JSON.stringify(sent.map(checkInput))],
      ),
    ])
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
  const matchesOf = new Map(matches.map((m) => [m.n, m.matches]))
  const rowOf = new Map(rows.map((r) => [r.n, r]))
  const byRow = new Map(checks.map((c) => [c.n, c]))
  return {
    headers,
    mapping,
    missingColumns: false,
    fileSha256,
    checkedAt: new Date().toISOString(),
    rows: rows.map((row) => {
      const check = byRow.get(row.n)
      const place = row.place ? placeOf(row.place) : undefined
      const problems: Problem[] = [...row.problems]
      const warnings: Warning[] = []
      if (check && place) {
        const where = { place: place.name_en, country: check.country_name ?? place.country }
        if (check.postal_ok === false) {
          const code = check.postal_problem && POSTAL_PROBLEM[check.postal_problem]
          if (!code)
            throw new Error(
              `import_check refused a postal code without a known reason (row ${row.n})`,
            )
          problems.push({
            field: "postal_code",
            code,
            params: { value: row.values.postal_code!, ...where },
          })
        }
        for (const code of check.warnings)
          warnings.push(
            code === "postal_unconfirmed"
              ? { field: "postal_code", code, params: { value: row.values.postal_code!, ...where } }
              : { field: "lat", code, params: where },
          )
        if (check.point_problem)
          problems.push({ field: "lat", code: check.point_problem, params: where })
        for (const r of check.refused) {
          const listing = check.candidates.find((c) => c.id === r.listing)?.name ?? ""
          problems.push(
            r.reason === "erased"
              ? { field: r.field, code: "erased", params: { listing } }
              : { field: "lat", code: "town_only", params: { listing } },
          )
        }
      }
      const candidates = check?.candidates ?? []
      const fileMatches = (matchesOf.get(row.n) ?? []).map((m) => ({
        ...m,
        differs: differing(rowOf.get(m.n)!, row),
      }))
      return {
        n: row.n,
        values: row.values,
        resolved: place ? placeLabel(place) : null,
        problems,
        warnings,
        candidates,
        fileMatches,
        seen: seenOf(
          candidates.map((c) => c.id),
          fileMatches.map((m) => m.n),
        ),
      }
    }),
  }
}
