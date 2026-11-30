import "server-only"

import type { Account } from "@/lib/claims"
import type { Db } from "@/lib/db/pool"

/*
 * Ticket 58 (FR-038, FR-034, FR-052; migration 0041): the admin report and the stale-records queue, as the database
 * counts them for stepped-up staff, for one country or all (geo-expansion ticket 08, migration 0055). Null when the
 * session is refused (the page sends the visitor to step up).
 */
export type QueueLatency = {
  decided: number
  medianHours: number | null
  waiting: number
  oldestDays: number | null
}
export type AdminReport = {
  /** Every country with records, with its listings, whatever the filter. */
  countries: { code: string; listings: number }[]
  listings: Partial<Record<"draft" | "published" | "suppressed" | "archived", number>>
  unclaimed: number
  moderation: Record<"claims" | "nominations" | "reports" | "media", QueueLatency>
  provenance: {
    listings: number
    listingsWithOrigin: number
    capabilities: number
    capabilitiesWithSource: number
  }
  privacy: {
    waiting: number
    pastTarget: number
    pastDue: number
    nextDue: string | null
    decided: number
    decidedLate: number
  }
  at: string
}
export type StaleRecord = {
  kind: "listing" | "claim" | "nomination" | "report" | "removal" | "media"
  id: string
  shopId: string | null
  label: string | null
  since: string
  thresholdDays: number
}

const refused = (error: unknown) => (error as { code?: string }).code === "42501"

export async function staffReport(
  db: Db,
  staff: Account,
  country: string | null = null,
): Promise<AdminReport | null> {
  try {
    const { rows } = await db.query<{ report: AdminReport }>(
      "select public.staff_report($1, $2, $3) as report",
      [staff.userId, staff.sessionToken, country],
    )
    return rows[0]!.report
  } catch (error) {
    if (refused(error)) return null
    throw error
  }
}

export async function staffStaleQueue(
  db: Db,
  staff: Account,
  country: string | null = null,
): Promise<StaleRecord[] | null> {
  try {
    const { rows } = await db.query<StaleRecord>(
      `select kind, id, shop_id as "shopId", label, since::text, threshold_days as "thresholdDays"
       from public.staff_stale_queue($1, $2, $3)`,
      [staff.userId, staff.sessionToken, country],
    )
    return rows
  } catch (error) {
    if (refused(error)) return null
    throw error
  }
}
