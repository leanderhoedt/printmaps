import "server-only"

import { createHash } from "node:crypto"

import type { Account } from "@/lib/claims"
import pg from "pg"

import type { Db } from "@/lib/db/pool"

import type { Choice, Mapping } from "./fields"
import { checkInput, readPlacedRows, type ImportContext } from "./preview"
import { autoMapping, readFile, type ImportSource } from "./rows"

/*
 * Ticket 57 (FR-036, TEST-SEAMS S10 `approveImport`, `rollbackImport`): a checked batch becomes private draft listings
 * with its source on record, and a batch can be rolled back once (migrations 0035, 0036). The file must be the one the
 * editor checked (its SHA-256); its rows are read again here and checked again by the database, which skips any it
 * would refuse, with the reason. Ticket 95: a row that may repeat a listing or an earlier row is imported only with
 * the editor's decision on what it is, made on what the preview showed; an approval sent twice is applied once.
 */
export type SkipReason =
  "place" | "postal" | "point" | "refused" | "duplicate" | "stale" | "privacy_removed" // D-068: it may be a listing removed at someone's request
/**
 * What an editor says a possible duplicate is, and what they saw (the preview row's `seen`); a skipped row stays
 * skipped even when nothing matches it any more.
 */
export type Decision = { choice: Exclude<Choice, "skip">; seen: string } | { choice: "skip" }
export type Applied = {
  /** Null when no row was ready, so nothing was sent and no batch made. */
  batch: string | null
  created: number
  skipped: { n: number; reason: SkipReason }[]
  /** Rows with a problem in the file itself, never sent. */
  unread: number
  /** The same approval was applied before (a retry or a second click): this is its result, nothing new was made. */
  repeated: boolean
}
/** A rollback's record: ids and counts, never names (D-063). */
export type RolledBack = { deleted: number; suppressed: string[]; kept: string[] }
export type ImportBatch = {
  id: string
  source: string
  licence: string
  captured: string
  created: number
  skipped: number
  decided: number
  createdAt: string
  rolledBackAt: string | null
  deleted: number | null
  suppressed: number | null
  /** The listings a rollback left for an editor, named as they are now. */
  kept: { id: string; name: string }[]
}

/**
 * An approval's key: the check (its time), the file, its columns, the decisions and the source, so a retry or a double
 * click is recognised and applied once, while a new check or any change makes a new approval.
 */
const approvalKey = (parts: {
  checkedAt: string
  fileSha256: string
  mapping: Mapping
  decisions: Record<string, Decision>
  source: ImportSource
}) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        parts.checkedAt,
        parts.fileSha256,
        parts.mapping,
        Object.entries(parts.decisions).sort(([a], [b]) => Number(a) - Number(b)),
        parts.source,
      ]),
    )
    .digest("hex")

const code = (error: unknown) => (error as { code?: string }).code

/**
 * One batch call with up to 30 seconds (lib/db/pool.ts gives every query 2): a staff action on up to 5,000 rows, which
 * takes about 0.8 s on an idle machine and was measured at 2.4 s under load (docs/review/evidence/57-import/batch-scale.md).
 */
async function batchQuery<T extends pg.QueryResultRow>(
  db: pg.Pool,
  text: string,
  values: unknown[],
) {
  const client = await db.connect()
  let failed: Error | undefined
  try {
    await client.query("begin")
    await client.query("set local statement_timeout = '30s'")
    // node-pg reads a query's own query_timeout over the pool's (lib/client.js); its types do not list it.
    const config: pg.QueryConfig & { query_timeout: number } = {
      text,
      values,
      query_timeout: 30_000,
    }
    const result = await client.query<T>(config)
    await client.query("commit")
    return result
  } catch (error) {
    failed = error as Error
    await client.query("rollback").catch(() => {})
    throw error
  } finally {
    client.release(failed) // a connection a timeout left busy is closed, not reused
  }
}

/**
 * Imports the ready rows of the checked file as draft listings. "changed": the file or its columns are not the ones
 * checked, or the file no longer reads (the editor checks it again); "rolledBack": this check's batch was imported and
 * rolled back since (a new check imports it anew); null: the session is refused.
 */
export async function applyImport(
  db: pg.Pool,
  staff: Account,
  input: {
    bytes: Uint8Array
    fileSha256: string
    /** The preview's `checkedAt` and its mapping as JSON: an approval applies the columns the editor saw. */
    checkedAt: string
    checkedMapping: string
    chosen: (headers: string[]) => Mapping | null
    source: ImportSource
    /** By row number: the editor's decisions on possible duplicates. */
    decisions: Record<string, Decision>
  },
  context: ImportContext,
): Promise<Applied | "changed" | "rolledBack" | null> {
  if (createHash("sha256").update(input.bytes).digest("hex") !== input.fileSha256) return "changed"
  const file = readFile(input.bytes)
  if ("problem" in file) return "changed"
  const headers = file.records[0]!
  const mapping = input.chosen(headers) ?? autoMapping(headers)
  if (mapping.name === null || mapping.place === null) return "changed"
  if (JSON.stringify(mapping) !== input.checkedMapping || Number.isNaN(Date.parse(input.checkedAt)))
    return "changed"
  const { rows } = await readPlacedRows(file.records, mapping, context)
  const ready = rows.filter((r) => !r.problems.length)
  if (!ready.length)
    return { batch: null, created: 0, skipped: [], unread: rows.length, repeated: false }
  try {
    const { rows: answer } = await batchQuery<Omit<Applied, "unread"> & { rolledBack: boolean }>(
      db,
      `select batch, created, skipped, repeated, rolled_back as "rolledBack"
       from public.import_apply($1, $2, $3, $4, $5, $6, $7)`,
      [
        staff.userId,
        staff.sessionToken,
        JSON.stringify(input.source),
        input.fileSha256,
        JSON.stringify(ready.map(checkInput)),
        JSON.stringify(input.decisions),
        approvalKey({ ...input, mapping }),
      ],
    )
    const { rolledBack, ...applied } = answer[0]!
    if (rolledBack) return "rolledBack"
    return { ...applied, unread: rows.length - ready.length }
  } catch (error) {
    if (code(error) === "42501") return null
    throw error
  }
}

/** Rolls a batch back; a batch rolled back already returns its record. "gone": no such batch; null: refused. */
export async function rollbackImport(
  db: pg.Pool,
  staff: Account,
  batch: string,
  reason: string,
): Promise<RolledBack | "gone" | null> {
  try {
    const { rows } = await batchQuery<RolledBack>(
      db,
      "select deleted, suppressed, kept from public.import_rollback($1, $2, $3, $4)",
      [staff.userId, staff.sessionToken, batch, reason],
    )
    return rows[0]!
  } catch (error) {
    if (code(error) === "42501") return null
    if (code(error) === "P0002") return "gone"
    throw error
  }
}

/** The batches, newest first (100). Null when the session is refused. */
export async function staffImportBatches(db: Db, staff: Account): Promise<ImportBatch[] | null> {
  try {
    const { rows } = await db.query<ImportBatch>(
      `select id, source, licence, captured::text, created, skipped, decided, created_at::text as "createdAt",
              rolled_back_at::text as "rolledBackAt", deleted, suppressed, kept
       from public.staff_import_batches($1, $2)`,
      [staff.userId, staff.sessionToken],
    )
    return rows
  } catch (error) {
    if (code(error) === "42501") return null
    throw error
  }
}
