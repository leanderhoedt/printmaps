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
  /** The required consent to mail the decision; the database refuses a claim without it. */
  updates: boolean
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
      "select * from public.request_claim($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)",
      [
        account.userId,
        account.sessionToken,
        request.shop,
        request.role,
        request.domainEmail,
        request.callback,
        request.other,
        request.notes,
        request.updates,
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
  shopSlug: string
  role: ClaimRole
  createdAt: string
  /** The decision's date and the reason the editor gave the claimant (never the internal note, ticket 39). */
  decidedAt: string | null
  reason: string | null
  /** When a later override ended this approved claim's ownership. */
  endedAt: string | null
  /** Another account's request for the same listing is pending (never who). */
  competing: boolean
}

/** The account's own claim, or null for anyone else's, an unknown id or no live session. */
export async function ownClaim(db: Db, account: Account, claim: string): Promise<OwnClaim | null> {
  try {
    const { rows } = await db.query<OwnClaim>(
      `select id, status, shop_slug as "shopSlug", role, created_at as "createdAt", decided_at as "decidedAt",
              decision_reason as reason, ended_at as "endedAt", competing
       from public.own_claim($1, $2, $3)`,
      [account.userId, account.sessionToken, claim],
    )
    return rows[0] ?? null
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

/** The host of a website, lower case and without `www.`, as request_claim compares it with an account's address. */
export const websiteHost = (website: string | null) =>
  website?.match(/^https?:\/\/(?:www\.)?([^/:?#]+)/i)?.[1]?.toLowerCase() ?? null

// Ticket 39 (FR-025, FR-029): the claims queue and its decisions, through the functions of migration 0014, which run
// as claim_reviewer after the staff check (the editor or admin role and a live, stepped-up session).

export type StaffClaim = {
  id: string
  status: Enum<"claim_request_status">
  shopId: string
  shopName: string
  shopSlug: string
  claimant: string
  role: ClaimRole
  domainEmail: boolean
  callback: boolean
  otherEvidence: boolean
  notes: string | null
  /** The public number on record, which a callback would use; never one the claimant gave. */
  publicPhone: string | null
  createdAt: string
  decidedAt: string | null
  reason: string | null
  note: string | null
  override: string | null
  /** When a later override ended this approved claim's ownership. */
  endedAt: string | null
  /** The listing's current owners' addresses. */
  owners: string[]
  /** Other claims on the listing still pending. */
  competing: number
}

/** Every pending claim, oldest first, then the 50 latest decisions; null when the actor is not staff. */
export async function staffClaims(db: Db, staff: Account): Promise<StaffClaim[] | null> {
  try {
    const { rows } = await db.query<StaffClaim>(
      `select id, status, shop_id as "shopId", shop_name as "shopName", shop_slug as "shopSlug", claimant,
              role, domain_email as "domainEmail", callback, other_evidence as "otherEvidence", notes,
              public_phone as "publicPhone", created_at as "createdAt", decided_at as "decidedAt",
              decision_reason as reason, internal_note as note, override_reason as override,
              ended_at as "endedAt", owners, competing
       from public.staff_claims($1, $2)`,
      [staff.userId, staff.sessionToken],
    )
    return rows
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

export type ClaimDecision = "approved" | "rejected"
/**
 * done; needs_override: the listing has an owner; conflict: already decided; invalid; refused: not staff, or the
 * editor's own claim.
 */
export type DecisionOutcome = "done" | "needs_override" | "conflict" | "invalid" | "refused"
export type DecisionResult = {
  outcome: DecisionOutcome
  /** The claimant's address, for the decision mail. */
  notify: string | null
  /** The owners an override ended, to tell them. */
  ended: string[]
  shop: string | null
  shopName: string | null
  shopSlug: string | null
}

/**
 * Approves (the claimant becomes the listing's one owner) or rejects a pending claim, with a reason and an optional
 * internal note; an approval over an existing owner needs `override`, a reason of its own, and ends that ownership.
 */
export async function decideClaim(
  db: Db,
  staff: Account,
  claim: string,
  decision: ClaimDecision,
  reason: string,
  note: string,
  override: string,
): Promise<DecisionResult> {
  const none = { notify: null, ended: [], shop: null, shopName: null, shopSlug: null }
  try {
    const { rows } = await db.query<DecisionResult>(
      `select outcome, notify, coalesce(ended, '{}') as ended, shop, shop_name as "shopName",
              shop_slug as "shopSlug"
       from public.decide_claim($1, $2, $3, $4, $5, $6, $7)`,
      [staff.userId, staff.sessionToken, claim, decision, reason, note, override],
    )
    return rows[0]!
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === "42501") return { outcome: "refused", ...none }
    if (code === "22023") return { outcome: "invalid", ...none }
    throw error
  }
}

// Ticket 49 (FR-028, FR-025): a listing's owners for staff, and ending one in a dispute (migration 0019).

export type StaffOwner = { userId: string; email: string; grantedAt: string }

/** The listing's owners; null when the actor is not staff. */
export async function staffOwners(
  db: Db,
  staff: Account,
  shop: string,
): Promise<StaffOwner[] | null> {
  try {
    const { rows } = await db.query<StaffOwner>(
      `select user_id as "userId", email, granted_at as "grantedAt" from public.staff_owners($1, $2, $3)`,
      [staff.userId, staff.sessionToken, shop],
    )
    return rows
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

export type OwnershipChange =
  | {
      outcome: "done"
      email: string
      successorEmail: string | null
      shopName: string
      shopSlug: string
    }
  | { outcome: "conflict" | "no_account" | "invalid" | "refused" }

const ownershipRefusal = (error: unknown): OwnershipChange => {
  const code = (error as { code?: string }).code
  if (code === "42501") return { outcome: "refused" }
  if (code === "22023") return { outcome: "invalid" }
  throw error
}

/**
 * Ends an owner's membership with a reason or, given another account's address, transfers it there. The addresses come
 * back for the notices: the former owner's, and the new owner's after a transfer.
 */
export async function changeOwnership(
  db: Db,
  staff: Account,
  shop: string,
  owner: string,
  reason: string,
  successor: string | null,
): Promise<OwnershipChange> {
  try {
    const { rows } = await db.query<OwnershipChange>(
      successor
        ? `select outcome, email, successor_email as "successorEmail", shop_name as "shopName",
                  shop_slug as "shopSlug"
           from public.transfer_ownership($1, $2, $3, $4, $6, $5)`
        : `select outcome, email, null as "successorEmail", shop_name as "shopName", shop_slug as "shopSlug"
           from public.end_ownership($1, $2, $3, $4, $5)`,
      [staff.userId, staff.sessionToken, shop, owner, reason, ...(successor ? [successor] : [])],
    )
    return rows[0]!
  } catch (error) {
    return ownershipRefusal(error)
  }
}
