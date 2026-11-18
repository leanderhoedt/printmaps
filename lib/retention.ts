import "server-only"

import type pg from "pg"

import { inactiveAccountMail } from "@/lib/mail/templates"
import type { MailTransport } from "@/lib/mail/transport"
import { purgeClaimDocuments } from "@/lib/claim-documents"
import { purgeMedia, sweepMediaOrphans } from "@/lib/media/assets"
import { formatDate } from "@/lib/shops/capability-labels"
import { report } from "@/lib/monitoring"

// Ticket 61 (FR-051, docs/operations/RETENTION.md, TEST-SEAMS S9): the retention job. It sends the inactivity notices
// that are due, then removes or pseudonymises everything expired (migration 0023, which owns every period). `at` is the
// job's clock: the database's own when omitted (production), an earlier instant in tests; the database refuses a later
// one. It logs counts only, never an address, an id or a value; the listings it released go back to the caller alone,
// so their pages can be refreshed.

export type RetentionDeps = { db: pg.Pool; transport: MailTransport; signInUrl: string }
export type RetentionCounts = Record<string, number>

export async function purge(
  { db, transport, signInUrl }: RetentionDeps,
  at?: Date,
): Promise<{ counts: RetentionCounts; released: string[] }> {
  const clock = at ?? null
  const due = await db.query<{ user_id: string; email: string; deletion_on: string }>(
    "select user_id, email, deletion_on::text from public.retention_notices(coalesce($1, now()))",
    [clock],
  )
  let noticed = 0
  for (const { user_id, email, deletion_on } of due.rows) {
    // Recorded only once it went, so a failed send is tried again on the next run.
    if (!(await transport.send(inactiveAccountMail(email, formatDate(deletion_on), signInUrl))).ok)
      continue
    const { rows } = await db.query<{ done: boolean }>(
      "select public.retention_noticed($1, coalesce($2, now())) as done",
      [user_id, clock],
    )
    if (rows[0]?.done) noticed++
  }
  const { rows } = await db.query<{
    data_class: string
    removed: string
    listings: string[] | null
  }>("select data_class, removed, listings from public.retention_purge(coalesce($1, now()))", [
    clock,
  ])
  // Not noticed: the mail could not be sent, or the account was active meanwhile.
  const counts: RetentionCounts = {
    inactivity_notices: noticed,
    notices_not_recorded: due.rows.length - noticed,
  }
  for (const row of rows) counts[row.data_class] = Number(row.removed)
  // Ticket 50: media not approved 30 days after upload, with their files (migration 0037), in its own transaction. A
  // failure is logged and counted, never thrown: the listings released above still need their pages refreshed, and
  // the rows stay for the next run.
  try {
    counts.media_drafts = await purgeMedia(db, clock)
  } catch (error) {
    report({
      event: "retention_purge_failed",
      part: "media_drafts",
      code: (error as { code?: string }).code ?? "no code",
    })
    counts.media_drafts_failed = 1
  }
  // Ticket 99: media files whose record is gone (a deletion that failed after its record went), an hour old or more.
  try {
    counts.media_orphans = await sweepMediaOrphans(db)
  } catch (error) {
    report({
      event: "retention_purge_failed",
      part: "media_orphans",
      code: (error as { code?: string }).code ?? "no code",
    })
    counts.media_orphans_failed = 1
  }
  // Ticket 53: claim documents 90 days after their claim's decision, with their files (the same pattern).
  try {
    counts.claim_documents = await purgeClaimDocuments(db, clock)
  } catch (error) {
    report({
      event: "retention_purge_failed",
      part: "claim_documents",
      code: (error as { code?: string }).code ?? "no code",
    })
    counts.claim_documents_failed = 1
  }
  console.info("retention_purge", JSON.stringify(counts))
  return { counts, released: rows.flatMap((r) => r.listings ?? []) }
}
