import "server-only"

import type { Db } from "@/lib/db/pool"
import type { Account } from "@/lib/claims"

// Ticket 44 (FR-033, FR-012; docs/04 event dictionary; TEST-SEAMS S9): meaningful activity as daily aggregate counts,
// through the functions of migration 0015. An event carries one small word from a fixed list (EVENTS), never a query,
// an address, a place someone stands, a session or anything about the visitor; the database checks the same list.

/** Each event and the only dimensions it may carry ("" for none). */
export const EVENTS = {
  search_performed: ["results", "none"],
  filter_applied: ["process", "product", "finishing", "region", "in_house"],
  profile_opened: ["search", "direct"],
  external_shop_click: ["card", "profile"],
  nomination_submitted: [""],
  listing_claim_approved: [""],
  social_export_created: [""],
  prepta_resource_opened: [""],
} as const
export type ActivityEvent = keyof typeof EVENTS
export type Dimension<E extends ActivityEvent> = (typeof EVENTS)[E][number]

/** Whether this pair is on the list (anything else is dropped, never stored). */
export const isActivity = (event: unknown, dimension: unknown): event is ActivityEvent =>
  typeof event === "string" &&
  Object.hasOwn(EVENTS, event) &&
  (EVENTS[event as ActivityEvent] as readonly string[]).includes(String(dimension ?? ""))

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
    console.error("Activity not recorded:", error instanceof Error ? error.message : error)
  }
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
