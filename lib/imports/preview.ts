import "server-only"

import type { Account } from "@/lib/claims"
import type { Db } from "@/lib/db/pool"
import type { DuplicateCandidate } from "@/lib/duplicates"
import type { GazetteerPlace } from "@/lib/gazetteer"

import {
  autoMapping,
  readFile,
  readRows,
  type FileProblem,
  type ImportRow,
  type Mapping,
  type Problem,
} from "./rows"

/*
 * Ticket 52 (FR-036, FR-054.3, FR-022, D-052, D-059; TEST-SEAMS S10 `previewImport`): the dry run. The file is read by
 * lib/imports/rows.ts; the database answers what only the atlas knows, for staff only (migration 0034 `import_check`):
 * each row's possible duplicates, its postal code and point as a shop write would take them, and the values a candidate
 * listing must never get back (erased on request, a point for a "town only" listing). Nothing is written.
 */
export type PreviewRow = Pick<ImportRow, "n" | "values" | "problems"> & {
  candidates: DuplicateCandidate[]
}
export type Preview = {
  headers: string[]
  mapping: Mapping
  /** Why no row was read: the file names no column for the name or the place. */
  problem?: "columns"
  rows: PreviewRow[]
}

type Check = {
  n: number
  candidates: DuplicateCandidate[]
  postal_ok: boolean | null
  point_problem: "uncovered" | "swapped" | "outside" | null
  refused: { field: string; listing: string; reason: "erased" | "town_only" }[]
}

const country = new Intl.DisplayNames(["en"], { type: "region" })

/** What a row is read against: the gazetteer (public data) and the active terms an import may list, by id. */
export type ImportContext = { places: GazetteerPlace[]; terms: Map<string, string> }

/**
 * Reads a CSV file and checks every row against the atlas. `mapping`: the editor's columns, or null to read them from
 * the header names. Null when the session is refused.
 */
export async function previewImport(
  db: Db,
  staff: Account,
  bytes: Uint8Array,
  mapping: Mapping | null,
  { places, terms }: ImportContext,
): Promise<Preview | { problem: FileProblem } | null> {
  const file = readFile(bytes)
  if ("problem" in file) return file
  const [headers, ...data] = file.records
  const columns = mapping ?? autoMapping(headers!)
  if (columns.name === null || columns.place === null)
    return { headers: headers!, mapping: columns, problem: "columns", rows: [] }
  const rows = readRows([headers!, ...data], columns, places, terms)
  let checks: Check[]
  try {
    ;({ rows: checks } = await db.query<Check>(
      "select n, candidates, postal_ok, point_problem, refused from public.import_check($1, $2, $3)",
      [
        staff.userId,
        staff.sessionToken,
        JSON.stringify(
          rows.map((r) => ({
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
          })),
        ),
      ],
    ))
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
  const byRow = new Map(checks.map((c) => [c.n, c]))
  const named = new Map(places.map((p) => [p.slug, p]))
  return {
    headers: headers!,
    mapping: columns,
    rows: rows.map((row) => {
      const check = byRow.get(row.n)
      const place = row.place ? named.get(row.place) : undefined
      const problems: Problem[] = [...row.problems]
      if (check && place) {
        const where = { place: place.name_en, country: country.of(place.country) ?? place.country }
        if (check.postal_ok === false)
          problems.push({
            field: "postal_code",
            code: "postal",
            params: { value: row.values.postal_code!, ...where },
          })
        if (check.point_problem)
          problems.push({ field: "lat", code: check.point_problem, params: where })
        for (const r of check.refused) {
          const listing = check.candidates.find((c) => c.id === r.listing)?.name ?? ""
          problems.push(
            r.reason === "erased"
              ? { field: r.field as Problem["field"], code: "erased", params: { listing } }
              : { field: "lat", code: "town_only", params: { listing } },
          )
        }
      }
      return { n: row.n, values: row.values, problems, candidates: check?.candidates ?? [] }
    }),
  }
}
