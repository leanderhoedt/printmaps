import "server-only"

import type { Db } from "@/lib/db/pool"
import { isActivity, type ActivityEvent, type Dimension } from "@/lib/activity-events"
import type { Account } from "@/lib/claims"
import { report } from "@/lib/monitoring"

export { EVENTS, isActivity, northStar } from "@/lib/activity-events"
export type { ActivityEvent, ActivityPair, Dimension } from "@/lib/activity-events"

// Ticket 44 (FR-033, FR-012; docs/04 event dictionary; TEST-SEAMS S9): meaningful activity as daily aggregate counts,
// through the functions of migration 0015. An event carries one small word from a fixed list (EVENTS), never a query,
// an address, a place someone stands, a session or anything about the visitor; the database checks the same list.

/**
 * Adds one to today's count. Measurement never breaks a page or an action: a failure is logged without the event's
 * context and swallowed.
 */
export async function recordEvent<E extends ActivityEvent>(
  db: Db,
  event: E,
  dimension: Dimension<E>,
): Promise<void> {
  if (!isActivity(event, dimension)) return
  try {
    await db.query("select public.record_activity($1, $2)", [event, dimension])
  } catch (error) {
    report({
      event: "activity_not_recorded",
      level: "warning",
      error,
    })
  }
}

/**
 * Ticket 104: street-tile failures seen in browsers go to the log as well (lib/monitoring), where an alert can watch
 * them: the first at once, then at most one line a minute per server process with the counts by kind since the last,
 * so a flood of beacons cannot flood the log. The database's daily counts are the record.
 */
const TILE_REPORT_MS = 60_000
let tileCounts: Partial<Record<Dimension<"map_tiles_failed">, number>> = {}
let tileReportedAt = -Infinity
export function reportTileFailure(kind: Dimension<"map_tiles_failed">, now = Date.now()) {
  tileCounts[kind] = (tileCounts[kind] ?? 0) + 1
  // ponytail: counts after the last line wait for the next failure; a timer would flush them if an alert needs it.
  if (now - tileReportedAt < TILE_REPORT_MS) return
  report({ event: "map_tiles_failed", level: "warning", counts: tileCounts })
  tileCounts = {}
  tileReportedAt = now
}

export type ActivityRow = { day: string; event: ActivityEvent; dimension: string; count: number }

/** The counts of the last `days` days, for staff; null when the actor is not staff with a step-up. */
export async function staffActivity(
  db: Db,
  staff: Account,
  days: number,
): Promise<ActivityRow[] | null> {
  try {
    const { rows } = await db.query<ActivityRow>(
      `select day, event, dimension, count from public.staff_activity($1, $2,
         ((now() at time zone 'utc')::date - $3::int))`,
      [staff.userId, staff.sessionToken, days - 1],
    )
    return rows
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}
