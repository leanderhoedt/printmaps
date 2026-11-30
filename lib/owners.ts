import "server-only"

import { getSessionCookie } from "better-auth/cookies"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"

import { COOKIE_PREFIX, type Auth } from "@/lib/auth/auth"
import { accountSession } from "@/lib/auth/server"
import { normalizeEmail } from "@/lib/auth/sign-in"
import type { Account } from "@/lib/claims"
import { appDb, type Db } from "@/lib/db/pool"
import { ENUMS, type Enum } from "@/lib/db/types"
import { isPublicWebsite, safeExternalUrl } from "@/lib/external-link"
import { format, messages } from "@/lib/messages"
import { EMAIL } from "@/lib/shops/contact-rules"
import { toE164 } from "@/lib/shops/phone"
import { report } from "@/lib/monitoring"

// Ticket 48 (FR-026, FR-027; docs/05; TEST-SEAMS S3, S4; scenarios 5 and 6): an approved owner's listings, through
// migration 0018. Every change an owner proposes waits for an editor in the reports queue (ticket 38) and publishes as
// a revision; OWNER_AUTOPUBLISH_FIELDS stays empty (FR-026). Confirming the details are current only dates the
// profile's "last owner update". The database checks the session and the membership for every call.

/** The fields an owner may propose (migration 0018's propose_owner_edit). */
export const OWNER_FIELDS = ["description", "website", "public_email", "public_phone"] as const
export type OwnerField = (typeof OWNER_FIELDS)[number]
/** Shown together under one permission and source (D-042). */
export const CONTACT_FIELDS: readonly string[] = ["public_email", "public_phone"]

export type OwnerShop = {
  id: string
  slug: string
  name: string
  listingStatus: Enum<"listing_status">
  lastOwnerUpdateAt: string | null
  /** When the owner last confirmed the details are current (D-058); apart from the owner-update date. */
  ownerConfirmedAt: string | null
  description: string | null
  website: string | null
  /** As the profile shows them: null when not public. */
  publicEmail: string | null
  publicPhone: string | null
  /** Contact fields holding a stored detail that is not the owner's own (not public, or from another source). */
  contactHeld: OwnerField[]
  /** Each field's proposal waiting for an editor. */
  pending: Partial<Record<OwnerField, string>>
  /** The listing's country (ISO code): a phone number is read there (geo-expansion ticket 06). */
  country: string
}

export type OwnerClaim = {
  id: string
  shopName: string
  status: Enum<"claim_request_status">
  createdAt: string
  endedAt: string | null
}

const refusedIsNull = (error: unknown) => {
  if ((error as { code?: string }).code === "42501") return null
  throw error
}

/** The account's listings, by name; null when the session is not live. */
export const ownerShops = (db: Db, account: Account) =>
  db
    .query<OwnerShop>(
      `select id, slug, name, listing_status as "listingStatus", last_owner_update_at as "lastOwnerUpdateAt",
              owner_confirmed_at as "ownerConfirmedAt", description, website, public_email as "publicEmail", public_phone as "publicPhone",
              contact_held as "contactHeld", pending, country
       from public.owner_shops($1, $2)`,
      [account.userId, account.sessionToken],
    )
    .then((r) => r.rows, refusedIsNull)

/** The account's claims, newest first; null when the session is not live. */
export const ownerClaims = (db: Db, account: Account) =>
  db
    .query<OwnerClaim>(
      `select id, shop_name as "shopName", status, created_at as "createdAt", ended_at as "endedAt"
       from public.owner_claims($1, $2)`,
      [account.userId, account.sessionToken],
    )
    .then((r) => r.rows, refusedIsNull)

/**
 * For an owner page: the listing `id` the signed-in account manages. Signed out, or the session ended, sign in and come
 * back to `path`; a listing no longer managed (the Proxy answered 403 before the page ran) is the 404.
 */
export async function requireOwnerShop(id: string, path: string): Promise<OwnerShop> {
  const session = await accountSession()
  const shops = session
    ? await ownerShops(appDb(), { userId: session.id, sessionToken: session.sessionToken })
    : null
  if (!shops) redirect(`/login?next=${encodeURIComponent(path)}`)
  return shops.find((listing) => listing.id === id) ?? notFound()
}

export type OwnerAccess = "owner" | "not_owner" | "signed_out" | "unavailable"

/**
 * For the Proxy: whether the request's session manages the listing. Without a session cookie nothing is looked up (the
 * database's state cannot change the answer); a failed lookup is "unavailable", never a guess.
 */
export async function ownerAccess(
  auth: Auth,
  db: Db,
  headers: Headers,
  shop: string,
): Promise<OwnerAccess> {
  if (!getSessionCookie(headers, { cookiePrefix: COOKIE_PREFIX })) return "signed_out"
  try {
    const session = await auth.api.getSession({ headers })
    if (!session) return "signed_out"
    if (!z.uuid().safeParse(shop).success) return "not_owner"
    const { rows } = await db.query<{ owns: boolean }>(
      "select public.owns_shop($1, $2, $3) as owns",
      [session.user.id, session.session.token, shop],
    )
    return rows[0]?.owns ? "owner" : "not_owner"
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return "signed_out"
    report({
      event: "owner_check_failed",
      error,
    })
    return "unavailable"
  }
}

const e = messages.owner.errors
const countryName = (code: string) =>
  new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code

/** A field's error message; a phone number's names the listing's country, where it is read. */
export const fieldError = (field: OwnerField, listing: Pick<OwnerShop, "country">) =>
  field === "public_phone"
    ? format(e.public_phone, { country: countryName(listing.country) })
    : e[field]

/**
 * The error for a proposed value, or null. The database checks the length, the email's and the website's rules again,
 * and that a phone number holds digits and punctuation only; whether the number is valid in the listing's country is
 * this check alone (lib/shops/phone.ts).
 */
export function proposalError(
  field: OwnerField,
  value: string,
  listing: Pick<OwnerShop, "country">,
): string | null {
  const length = [...value].length
  if (length < 1 || length > 500) return fieldError(field, listing)
  if (field === "website" && !isPublicWebsite(value)) return e.website
  if (field === "public_email" && (!normalizeEmail(value) || !EMAIL.test(value) || length > 254))
    return e.public_email
  if (field === "public_phone" && !toE164(value, listing.country)) return fieldError(field, listing)
  return null
}

/** One listing the account manages, or null (not managed, or the session ended). */
export const ownerShop = async (db: Db, account: Account, shop: string) =>
  (await ownerShops(db, account))?.find((listing) => listing.id === shop) ?? null

export type ProposalOutcome = "done" | "invalid" | "refused" | "erased"

/**
 * Sends a proposal for one field of a listing the account manages; a waiting one for that field is replaced. `listing`:
 * the caller's ownerShop answer for `shop`, else it is read here (a phone number is read in its country).
 */
export async function proposeEdit(
  db: Db,
  account: Account,
  shop: string,
  field: OwnerField,
  value: string,
  listing?: Pick<OwnerShop, "id" | "country">,
): Promise<ProposalOutcome> {
  if (!z.uuid().safeParse(shop).success || !(OWNER_FIELDS as readonly string[]).includes(field))
    return "invalid"
  const trimmed = value.trim()
  const managed = listing ?? (await ownerShop(db, account, shop))
  if (!managed || managed.id !== shop) return "refused"
  if (proposalError(field, trimmed, managed)) return "invalid"
  // A website is stored as the browser would follow it; an email as the sign-in form normalises one; a phone number
  // in E.164.
  const stored =
    field === "website"
      ? safeExternalUrl(trimmed)
      : field === "public_email"
        ? normalizeEmail(trimmed)
        : field === "public_phone"
          ? toE164(trimmed, managed.country)
          : trimmed
  try {
    await db.query("select public.propose_owner_edit($1, $2, $3, $4, $5)", [
      account.userId,
      account.sessionToken,
      shop,
      field satisfies (typeof ENUMS.report_field)[number],
      stored,
    ])
    return "done"
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === "42501") return "refused"
    // Ticket 92: the value was removed from this listing at someone's request (FR-052.7).
    if (code === "22023")
      return (error as { message?: string }).message === "erased" ? "erased" : "invalid"
    throw error
  }
}

/** Dates the listing's last owner update today; null when the account does not manage it. */
export async function confirmDetails(db: Db, account: Account, shop: string) {
  if (!z.uuid().safeParse(shop).success) return null
  return db
    .query<{ day: string }>("select public.confirm_owner_details($1, $2, $3)::text as day", [
      account.userId,
      account.sessionToken,
      shop,
    ])
    .then((r) => r.rows[0]!.day, refusedIsNull)
}

/** Ticket 49: the owner steps back from the listing; true when no owner is left (the label goes). Null when refused. */
export async function unclaimShop(db: Db, account: Account, shop: string) {
  if (!z.uuid().safeParse(shop).success) return null
  return db
    .query<{ unclaimed: boolean }>("select public.unclaim_shop($1, $2, $3) as unclaimed", [
      account.userId,
      account.sessionToken,
      shop,
    ])
    .then((r) => r.rows[0]!.unclaimed, refusedIsNull)
}

/** Ticket 49 (FR-028): the owner asks for the listing's removal, as a problem report marked as theirs. */
export async function requestRemoval(
  db: Db,
  account: Account,
  shop: string,
  why: string,
): Promise<ProposalOutcome> {
  const text = why.trim()
  if (!z.uuid().safeParse(shop).success || [...text].length < 10 || [...text].length > 1000)
    return "invalid"
  try {
    await db.query("select public.request_removal($1, $2, $3, $4)", [
      account.userId,
      account.sessionToken,
      shop,
      text,
    ])
    return "done"
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === "42501") return "refused"
    if (code === "22023") return "invalid"
    throw error
  }
}
