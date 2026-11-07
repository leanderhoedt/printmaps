import "server-only"

import type { Db } from "@/lib/db/pool"
import type { Enum } from "@/lib/db/types"

// Ticket 33 (FR-025, FR-014, FR-024; TEST-SEAMS S3): an account asks to manage an unclaimed listing, through the
// functions of migration 0013. They run as claim_requester and check, by its token, that the caller holds the
// account's live session, so the app role alone can file or read no claim. A claim stays pending; the database decides
// the email-domain and callback signals itself, and neither approves anything.

/** The signed-in account and its Better Auth session's token, which the database checks (never sent anywhere). */
export type Account = { userId: string; sessionToken: string }
export type ClaimRole = Enum<"claim_role">

export type ClaimRequest = {
  shop: string
  role: ClaimRole
  domainEmail: boolean
  callback: boolean
  other: boolean
  notes: string
  news: boolean
}

/** done or exists (with the claim); unavailable: not published, or claimed; limited: 5 pending; invalid; refused. */
export type ClaimOutcome = "done" | "exists" | "unavailable" | "limited" | "invalid" | "refused"

export async function requestClaim(
  db: Db,
  account: Account,
  request: ClaimRequest,
): Promise<{ outcome: ClaimOutcome; claim: string | null }> {
  try {
    const { rows } = await db.query<{ outcome: ClaimOutcome; claim: string | null }>(
      "select * from public.request_claim($1, $2, $3, $4, $5, $6, $7, $8, $9)",
      [
        account.userId,
        account.sessionToken,
        request.shop,
        request.role,
        request.domainEmail,
        request.callback,
        request.other,
        request.notes,
        request.news,
      ],
    )
    return rows[0]!
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === "42501") return { outcome: "refused", claim: null }
    if (code === "22023") return { outcome: "invalid", claim: null }
    throw error
  }
}

export type OwnClaim = {
  id: string
  status: Enum<"claim_request_status">
  shopId: string
  shopName: string
  shopSlug: string
  role: ClaimRole
  domainEmail: boolean
  callback: boolean
  otherEvidence: boolean
  createdAt: string
  /** Another account's request for the same listing is pending (never who). */
  competing: boolean
}

/** The account's own claim, or null for anyone else's, an unknown id or no live session. */
export async function ownClaim(db: Db, account: Account, claim: string): Promise<OwnClaim | null> {
  try {
    const { rows } = await db.query<OwnClaim>(
      `select id, status, shop_id as "shopId", shop_name as "shopName", shop_slug as "shopSlug", role,
              domain_email as "domainEmail", callback, other_evidence as "otherEvidence", created_at as "createdAt",
              competing
       from public.own_claim($1, $2, $3)`,
      [account.userId, account.sessionToken, claim],
    )
    return rows[0] ?? null
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

/** The host of a website, without `www.`, as the database compares it with an account's address. */
export const websiteHost = (website: string | null) =>
  website?.match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i)?.[1]?.toLowerCase() ?? null
