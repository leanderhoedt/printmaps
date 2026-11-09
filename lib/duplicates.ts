import "server-only"

import type { Account } from "@/lib/claims"
import type { Db } from "@/lib/db/pool"
import type { Enum } from "@/lib/db/types"

/*
 * Ticket 37 (FR-022; TEST-SEAMS S2): listings that may be the same business, with why (migration 0028). For staff only:
 * the database checks the editor's session; a refused session reads as null. Never merged here: an editor decides, and
 * merging is ticket 31.
 */
export type DuplicateReason = "website_domain" | "normalized_name" | "proximity"
export type DuplicateCandidate = {
  id: string
  name: string
  slug: string
  status: Enum<"listing_status">
  reasons: DuplicateReason[]
}

const refused = (error: unknown) => (error as { code?: string }).code === "42501"

/** The candidates for a nomination, the listing made from it left out. */
export async function nominationDuplicates(
  db: Db,
  staff: Account,
  nomination: string,
): Promise<DuplicateCandidate[] | null> {
  try {
    return (
      await db.query<DuplicateCandidate>(
        "select id, name, slug, status, reasons from public.nomination_duplicates($1, $2, $3)",
        [staff.userId, staff.sessionToken, nomination],
      )
    ).rows
  } catch (error) {
    if (refused(error)) return null
    throw error
  }
}

/** The candidates for any shop being added (the importer's, ticket 52): a point when known, else a postal code. */
export async function duplicateCandidates(
  db: Db,
  staff: Account,
  shop: {
    name: string
    website: string | null
    place: string
    postalCode?: string | null
    point?: [number, number] | null
  },
): Promise<DuplicateCandidate[] | null> {
  try {
    return (
      await db.query<DuplicateCandidate>(
        "select id, name, slug, status, reasons from public.duplicate_candidates($1, $2, $3, $4, $5, $6, $7, $8)",
        [
          staff.userId,
          staff.sessionToken,
          shop.name,
          shop.website,
          shop.place,
          shop.postalCode ?? null,
          shop.point?.[0] ?? null,
          shop.point?.[1] ?? null,
        ],
      )
    ).rows
  } catch (error) {
    if (refused(error)) return null
    throw error
  }
}
