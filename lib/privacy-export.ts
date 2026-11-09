import "server-only"

import type { Db } from "@/lib/db/pool"
import type { Actor } from "@/lib/listings"

// Ticket 59 (FR-052.6): an access request, answered by an admin. The database gathers everything linked to the address
// (migration 0025, personal_data_export) and audits the export without the address; this module only shapes the
// answer. "refused": not a stepped-up admin; "invalid": not an email address.
export type PersonalDataExport = Record<string, unknown> & { email_address: string }

export async function exportPersonalData(
  db: Db,
  admin: Actor,
  address: string,
): Promise<PersonalDataExport | "refused" | "invalid"> {
  try {
    const { rows } = await db.query<{ export: PersonalDataExport }>(
      `select public.personal_data_export($1, $2, $3) as export`,
      [admin.userId, admin.sessionToken, address],
    )
    return rows[0]!.export
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === "42501") return "refused"
    if (code === "22023") return "invalid"
    throw error
  }
}

/** The file's name: the day and nothing about the person (the address stays inside the file). */
export const exportFileName = (at: Date) =>
  `print-shop-atlas-personal-data-${at.toISOString().slice(0, 10)}.json`
