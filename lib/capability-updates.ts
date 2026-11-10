import "server-only"

import type { Account } from "@/lib/claims"
import type { Db } from "@/lib/db/pool"
import type { Enum } from "@/lib/db/types"
import { refusal } from "@/lib/listings"

/*
 * Ticket 51 (FR-026, FR-029, FR-015; spec §8 scenario 6; D-016): owners propose what they make and whether in-house;
 * editors approve it as "Owner reported", and only their documented check says "Editor checked" (migration 0031). The
 * owner never names an evidence level. Each function runs in the database as capability_keeper, which checks the
 * owner's membership or the editor's stepped-up session first; a refused session reads as "refused" (or null).
 */
export type Provision = Enum<"provision">
export type EvidenceLevel = Enum<"evidence_level">
/** An owner's wanted state per term: a provision, or null for "not offered". */
export type CapabilityChanges = Record<string, Provision | null>
export type CapabilityOutcome = "done" | "conflict" | "invalid" | "refused"

export type HeldCapability = {
  termId: string
  provision: Provision
  evidenceLevel: EvidenceLevel
  confirmedAt: string
}
export type CapabilityProposal = {
  id: string
  shopId: string
  shopName: string
  shopSlug: string
  changes: CapabilityChanges
  createdAt: string
}
export type StaffCapability = HeldCapability & {
  label: string
  kind: Enum<"taxonomy_kind">
  active: boolean
  /** The active check's evidence, only while the capability is editor_verified. */
  check: { url: string; note: string | null; checkedAt: string } | null
}

const code = (error: unknown) => (error as { code?: string }).code
async function refusedAsNull<T>(run: Promise<T>): Promise<T | null> {
  try {
    return await run
  } catch (error) {
    if (code(error) === "42501") return null
    throw error
  }
}

/** The listing's capabilities as its owner sees them; null when the account does not manage it. */
export const ownerCapabilities = (db: Db, owner: Account, shop: string) =>
  refusedAsNull(
    db
      .query<HeldCapability>(
        `select term_id as "termId", provision, evidence_level as "evidenceLevel", confirmed_at::text as "confirmedAt"
         from public.owner_capabilities($1, $2, $3)`,
        [owner.userId, owner.sessionToken, shop],
      )
      .then((r) => r.rows),
  )

/** The owner's proposal waiting for an editor (undefined: none); null when the account does not manage the listing. */
export const ownerCapabilityProposal = (db: Db, owner: Account, shop: string) =>
  refusedAsNull(
    db
      .query<{ changes: CapabilityChanges; createdAt: string }>(
        `select changes, created_at::text as "createdAt" from public.owner_capability_proposal($1, $2, $3)`,
        [owner.userId, owner.sessionToken, shop],
      )
      .then((r) => r.rows[0]),
  )

/** Sends what differs from the listing for review: sent, unchanged (nothing differs), invalid or refused. */
export async function proposeCapabilities(
  db: Db,
  owner: Account,
  shop: string,
  wanted: CapabilityChanges,
): Promise<"sent" | "unchanged" | "invalid" | "refused"> {
  try {
    const { rows } = await db.query<{ outcome: "sent" | "unchanged" }>(
      "select public.propose_capabilities($1, $2, $3, $4) as outcome",
      [owner.userId, owner.sessionToken, shop, JSON.stringify(wanted)],
    )
    return rows[0]!.outcome
  } catch (error) {
    return refusal(error)
  }
}

/** Every pending owner proposal, oldest first; null when the actor is not staff with a step-up. */
export const staffCapabilityProposals = (db: Db, staff: Account) =>
  refusedAsNull(
    db
      .query<CapabilityProposal>(
        `select id, shop_id as "shopId", shop_name as "shopName", shop_slug as "shopSlug", changes,
                created_at::text as "createdAt"
         from public.staff_capability_proposals($1, $2)`,
        [staff.userId, staff.sessionToken],
      )
      .then((r) => r.rows),
  )

/**
 * Approves (as "Owner reported", dated when the owner sent it) or rejects an owner's proposal, with a reason. stale: its
 * author no longer manages the listing. `shop` is the proposal's listing, whose tags a done decision expires.
 */
export async function decideCapabilityProposal(
  db: Db,
  staff: Account,
  proposal: string,
  decision: "approved" | "rejected",
  reason: string,
): Promise<{ outcome: CapabilityOutcome | "stale"; shop?: string }> {
  try {
    const { rows } = await db.query<{
      outcome: "done" | "conflict" | "stale"
      shop: string | null
    }>("select outcome, shop from public.decide_capability_proposal($1, $2, $3, $4, $5)", [
      staff.userId,
      staff.sessionToken,
      proposal,
      decision,
      reason,
    ])
    return { outcome: rows[0]!.outcome, shop: rows[0]!.shop ?? undefined }
  } catch (error) {
    return { outcome: refusal(error) }
  }
}

/** A listing's capabilities with their evidence, for the editor; null when not staff with a step-up. */
export const staffCapabilities = (db: Db, staff: Account, shop: string) =>
  refusedAsNull(
    db
      .query<
        Omit<StaffCapability, "check"> & {
          url: string | null
          note: string | null
          checkedAt: string | null
        }
      >(
        `select term_id as "termId", label, kind, active, provision, evidence_level as "evidenceLevel",
                confirmed_at::text as "confirmedAt", evidence_url as url, note, checked_at::text as "checkedAt"
         from public.staff_capabilities($1, $2, $3)`,
        [staff.userId, staff.sessionToken, shop],
      )
      .then((r) =>
        r.rows.map(({ url, note, checkedAt, ...rest }): StaffCapability => ({
          ...rest,
          check: url && checkedAt ? { url, note, checkedAt } : null,
        })),
      ),
  )

/**
 * An editor's check, against documented evidence (a public web address), of the provision they saw: "Editor checked",
 * today. conflict: already checked, or the provision changed meanwhile.
 */
export async function checkCapability(
  db: Db,
  staff: Account,
  shop: string,
  term: string,
  seen: Provision,
  evidence: string,
  note: string,
): Promise<CapabilityOutcome> {
  try {
    const { rows } = await db.query<{ outcome: "done" | "conflict" }>(
      "select public.check_capability($1, $2, $3, $4, $5, $6, $7) as outcome",
      [staff.userId, staff.sessionToken, shop, term, seen, evidence, note],
    )
    return rows[0]!.outcome
  } catch (error) {
    return refusal(error)
  }
}

/**
 * Withdraws the check, with a reason: the capability is again as it was before it. unrecorded: a check made before
 * evidence was kept (the demo fixtures), which cannot be undone exactly.
 */
export async function withdrawCapabilityCheck(
  db: Db,
  staff: Account,
  shop: string,
  term: string,
  reason: string,
): Promise<CapabilityOutcome | "unrecorded"> {
  try {
    const { rows } = await db.query<{ outcome: "done" | "conflict" | "unrecorded" }>(
      "select public.withdraw_capability_check($1, $2, $3, $4, $5) as outcome",
      [staff.userId, staff.sessionToken, shop, term, reason],
    )
    return rows[0]!.outcome
  } catch (error) {
    return refusal(error)
  }
}
