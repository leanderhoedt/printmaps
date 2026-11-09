import "server-only"

import type { Db } from "@/lib/db/pool"
import { inactiveAccountMail } from "@/lib/mail/templates"
import type { MailTransport } from "@/lib/mail/transport"
import { formatDate } from "@/lib/shops/capability-labels"

// Ticket 61 (FR-051, docs/operations/RETENTION.md, TEST-SEAMS S9): the retention job. It sends the inactivity notices
// that are due, then removes or pseudonymises everything expired (migration 0023, which owns every period). `at` is the
// job's clock: now in production, an earlier instant in tests; the database refuses one later than now. It returns,
// and logs, counts only: never an address, an id or a value.

export type RetentionDeps = { db: Db; transport: MailTransport; signInUrl: string }
export type RetentionCounts = Record<string, number>

const DAY = 86_400_000

export async function purge(
  { db, transport, signInUrl }: RetentionDeps,
  at: Date = new Date(),
): Promise<RetentionCounts> {
  // The notice names the day the account goes: 30 days after it is sent, as retention_purge applies.
  const deletion = formatDate(new Date(at.getTime() + 30 * DAY).toISOString())
  const due = await db.query<{ user_id: string; email: string }>(
    "select user_id, email from public.retention_notices($1)",
    [at],
  )
  let noticed = 0
  for (const { user_id, email } of due.rows) {
    // Recorded only once it went, so a failed send is tried again on the next run.
    if (!(await transport.send(inactiveAccountMail(email, deletion, signInUrl))).ok) continue
    const { rows } = await db.query<{ done: boolean }>(
      "select public.retention_noticed($1, $2) as done",
      [user_id, at],
    )
    if (rows[0]?.done) noticed++
  }
  const { rows } = await db.query<{ data_class: string; removed: string }>(
    "select data_class, removed from public.retention_purge($1)",
    [at],
  )
  const counts: RetentionCounts = {
    inactivity_notices: noticed,
    notices_failed: due.rows.length - noticed,
  }
  for (const row of rows) counts[row.data_class] = Number(row.removed)
  console.info("retention_purge", JSON.stringify(counts))
  return counts
}
