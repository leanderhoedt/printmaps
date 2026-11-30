import "server-only"

import { randomUUID } from "node:crypto"

import { cache } from "react"
import { z } from "zod"

import { fingerprint, recipientSlot } from "@/lib/abuse"
import { normalizeEmail } from "@/lib/auth/sign-in"
import type { Account } from "@/lib/claims"
import type { Db } from "@/lib/db/pool"
import { ENUMS, type Enum } from "@/lib/db/types"
import { isPublicWebsite, safeExternalUrl } from "@/lib/external-link"
import type { Outcome } from "@/lib/listings"
import { correctionReceivedMail, removalReceivedMail } from "@/lib/mail/templates"
import type { MailTransport } from "@/lib/mail/transport"
import { format, messages } from "@/lib/messages"
import { report } from "@/lib/monitoring"

// Ticket 38 (FR-021, FR-035, FR-013; scenario 4): anyone suggests a correction to a published listing or reports a
// problem with it, through migration 0016. Nothing public changes on a report: it waits for an editor, whose approval
// of a correction (name, website, postal code, description) applies it as a revision. The visitor's words are stored
// as text and shown as text. Their email, when given, only receives the receipt (the 07 template, with the listing's
// own name and nothing they typed) and is never stored. Reports use the nominations' limits: 5 an hour per client,
// under their own key, and 5 receipts an hour per address (recipientSlot).

export type ReportKind = Enum<"report_kind">
export type ReportField = Enum<"report_field">
export type ReportErrorField = "field" | "value" | "evidence" | "details" | "email" | "notify"
export type ReportInput = {
  kind: string
  field: string
  value: string
  evidence: string
  details: string
  email: string
  notify: boolean
  trap: string
}
export type ReportState =
  | { status: "idle" }
  | { status: "invalid"; errors: Partial<Record<ReportErrorField, string>>; input: ReportInput }
  | { status: "rate_limited"; minutes: number; input: ReportInput }
  | { status: "failed"; input: ReportInput }
  | { status: "received" }

export type ReportDeps = {
  db: Db // atlas_app: files the report and counts requests
  publicDb: Db // atlas_public: the listing must be published
  transport: MailTransport
  hmacSecret: string | undefined
}

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.trim() : "")

export const reportInput = (form: FormData): ReportInput => ({
  kind: text(form.get("kind")),
  field: text(form.get("field")),
  value: text(form.get("value")),
  evidence: text(form.get("evidence")),
  details: text(form.get("details")),
  email: text(form.get("email")),
  notify: form.get("notify") === "on",
  trap: text(form.get("leave_blank")),
})

const e = messages.report.errors
// The fields the public form offers; the contact fields are an owner's to propose (lib/owners.ts, migration 0018).
const FIELDS: readonly string[] = [
  "name",
  "website",
  "postal_code",
  "description",
  "capability",
  "other",
] satisfies ReportField[]
/**
 * Ticket 92 (D-052): the one detail a removal or privacy request may name instead of the whole listing (empty: the whole
 * listing). "other" is decided by an editor with the listing tools.
 */
export const PERSONAL_DETAILS = ["public_email", "public_phone", "description", "other"] as const
export type PersonalDetail = (typeof PERSONAL_DETAILS)[number]
const length = (value: string) => [...value].length

/** Every error at once, keyed by field (empty when the input is valid). */
export function reportErrors(input: ReportInput): Partial<Record<ReportErrorField, string>> {
  const errors: Partial<Record<ReportErrorField, string>> = {}
  const removal = input.kind === "removal_privacy"
  const correction = input.kind !== "report_problem" && !removal
  if (correction && !FIELDS.includes(input.field)) errors.field = e.field
  if (removal && input.field && !(PERSONAL_DETAILS as readonly string[]).includes(input.field))
    errors.field = e.field
  if (correction && (length(input.value) < 1 || length(input.value) > 500)) errors.value = e.value
  // TEST-SEAMS C-XSS and docs/05 (SSRF): a website, and the evidence, only ever a public web address.
  else if (correction && input.field === "website" && !isPublicWebsite(input.value))
    errors.value = e.website
  if (input.evidence && !isPublicWebsite(input.evidence)) errors.evidence = e.evidence
  if (length(input.details) > 1000 || (!correction && length(input.details) < 10))
    errors.details = e.details
  if (input.email && !normalizeEmail(input.email)) errors.email = e.email
  // A removal or privacy request is answered by email (FR-052.4), so it needs an address; the receipt goes always.
  if (removal && !input.email) errors.email = e.emailRequired
  if (input.notify && !input.email && !removal) errors.notify = e.notify
  return errors
}

/**
 * The published listing a report is about, or null (the Proxy has already answered 404 for any other id). Once per
 * request: the page and its metadata share it.
 */
export const reportTarget = cache(async (db: Db, shop: string) => {
  if (!z.uuid().safeParse(shop).success) return null
  const { rows } = await db.query<{ name: string; slug: string }>(
    "select name, slug from public.public_shops where id = $1",
    [shop],
  )
  return rows[0] ?? null
})

/** The fields an approved correction changes on the listing; the others are acknowledged (decide_report). */
export const APPLIED_FIELDS: readonly ReportField[] = [
  "name",
  "website",
  "postal_code",
  "description",
]

const schema = z.object({ shop: z.uuid(), kind: z.enum(ENUMS.report_kind) })

/** Files a report on a published listing, or says why not. */
export async function submitReport(
  shop: string,
  input: ReportInput,
  ip: string,
  deps: ReportDeps,
): Promise<ReportState> {
  if (input.trap) return { status: "received" } // a bot filled the hidden field: nothing is stored
  const parsed = schema.safeParse({ shop, kind: input.kind || "correction" })
  if (!parsed.success) return { status: "failed", input }
  const errors = reportErrors(input)
  if (Object.keys(errors).length) return { status: "invalid", errors, input }
  const listing = await reportTarget(deps.publicDb, shop).catch(() => null)
  if (!listing || !deps.hmacSecret) return { status: "failed", input }
  const wait = await deps.db
    .query<{ wait: number }>("select public.take_nomination_slot($1) as wait", [
      fingerprint(deps.hmacSecret, `report-ip:${ip}`),
    ])
    .then((r) => r.rows[0]?.wait ?? null)
    .catch(() => null)
  if (wait === null) return { status: "failed", input }
  if (wait > 0) return { status: "rate_limited", minutes: Math.ceil(wait / 60), input }
  const correction = parsed.data.kind === "correction"
  const removal = parsed.data.kind === "removal_privacy"
  const email = input.email ? normalizeEmail(input.email) : null
  const id = randomUUID()
  const field = correction || (removal && input.field) ? input.field : null
  const value = !correction
    ? null
    : input.field === "website"
      ? safeExternalUrl(input.value)
      : input.value
  try {
    await deps.db.query(
      `insert into public.reports (id, shop_id, kind, field, suggested_value, evidence_url, details,
                                   requester_email)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        shop,
        parsed.data.kind,
        field,
        value,
        input.evidence ? safeExternalUrl(input.evidence) : null,
        input.details || null,
        removal ? email : null, // only a removal request keeps its address, for the decision (ticket 61 purges it)
      ],
    )
  } catch (error) {
    report({
      event: "report_not_saved",
      error,
    })
    return { status: "failed", input }
  }
  // The audit trail (TEST-SEAMS S2), best effort as for nominations: the report is in, so the visitor is never asked to
  // send it again.
  await deps.db
    .query(
      "insert into public.audit_events (actor, action, details) values ('public', 'report.created', $1)",
      [
        {
          report: id,
          shop,
          kind: parsed.data.kind,
          field,
        },
      ],
    )
    .catch(() => report({ event: "audit_not_written", action: "report" }))
  if ((input.notify || removal) && email) {
    // Best effort, as the nomination receipt, and the page never claims it was sent.
    const recipient = await recipientSlot(deps.db, deps.hmacSecret, email)
    const sent =
      recipient === 0
        ? await deps.transport.send(
            (removal ? removalReceivedMail : correctionReceivedMail)(email, listing.name),
          )
        : {
            ok: false as const,
            reason: recipient === null ? "recipient limit check" : "recipient limit",
          }
    if (!sent.ok) report({ event: "report_receipt_not_sent", reason: sent.reason })
  }
  return { status: "received" }
}

// The editors' side, through the functions of migration 0016 (report_reviewer, after the staff check).

export type StaffReport = {
  id: string
  shopId: string
  shopName: string
  shopSlug: string
  kind: ReportKind
  field: ReportField | null
  suggestedValue: string | null
  evidenceUrl: string | null
  details: string | null
  /** An owner's proposal (ticket 48), not a visitor's report. */
  owner: boolean
  /** A removal or privacy request's due date, and when this request hid its listing (ticket 47). */
  dueOn: string | null
  suppressedAt: string | null
  status: Enum<"report_status">
  createdAt: string
  decidedAt: string | null
  reason: string | null
  note: string | null
  before: string | null
  after: string | null
  /** A waiting removal request's detail as the listing holds it now (ticket 92), for the editor. */
  listingValue: string | null
}

/** Every pending report, oldest first, then the 50 latest decisions; null when the actor is not staff. */
export async function staffReports(db: Db, staff: Account): Promise<StaffReport[] | null> {
  try {
    const { rows } = await db.query<StaffReport>(
      `select id, shop_id as "shopId", shop_name as "shopName", shop_slug as "shopSlug", kind, field,
              suggested_value as "suggestedValue", evidence_url as "evidenceUrl", details, owner,
              due_on as "dueOn", suppressed_at as "suppressedAt",
              status, created_at as "createdAt", decided_at as "decidedAt",
              decision_reason as reason, internal_note as note, before, after, listing_value as "listingValue"
       from public.staff_reports($1, $2)`,
      [staff.userId, staff.sessionToken],
    )
    return rows
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

/** What the editor reviews before approving a correction (migration 0049): a postal code the gazetteer does not confirm. */
export type CorrectionWarning = "postal_unconfirmed"

/**
 * Geo-expansion ticket 01 (ADR-0012 §6): the warnings for a correction, as a shop write with its value would raise them
 * (`shop_place_check`); empty for any other report, null when the actor is not staff with a step-up.
 */
export async function correctionWarnings(
  db: Db,
  staff: Account,
  report: string,
): Promise<CorrectionWarning[] | null> {
  try {
    const { rows } = await db.query<{ warnings: CorrectionWarning[] }>(
      "select public.correction_warnings($1, $2, $3) as warnings",
      [staff.userId, staff.sessionToken, report],
    )
    return rows[0]!.warnings
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return null
    throw error
  }
}

/**
 * Approves or rejects a pending report; `changed` when the decision changed the public listing. For a request to remove
 * personal data from the description (ticket 92): `replacement`, the editor's redacted description (empty: none), and
 * `erase`, the personal data it removes, one per line; for other personal data, `erase` and `coarsen` (the listing
 * shows its town only and its stored point is deleted, for a home address).
 */
export async function decideReport(
  db: Db,
  staff: Account,
  report: string,
  decision: "approved" | "rejected",
  reason: string,
  note: string,
  replacement = "",
  erase = "",
  coarsen = false,
): Promise<{
  /**
   * stale: its author no longer manages the listing; needs_both: an owner's contact detail needs the other too; erased:
   * the value was removed from this listing on request; empty: the listing no longer shows the detail to remove;
   * names_detail: the reason or note names the value being removed; vague: a named value too general to block (one
   * short word); business_field: a named value in the business's name or website, a place's name or a specialty's
   * name or alias (D-059).
   */
  outcome:
    | Outcome
    | "stale"
    | "needs_both"
    | "erased"
    | "empty"
    | "names_detail"
    | "vague"
    | "business_field"
  shop: string | null
  changed: boolean
}> {
  try {
    const { rows } = await db.query<{
      outcome:
        "done" | "conflict" | "stale" | "needs_both" | "erased" | "privacy_match" | "privacy_erased"
      shop: string | null
      changed: boolean
    }>("select * from public.decide_report($1, $2, $3, $4, $5, $6, $7, $8, $9)", [
      staff.userId,
      staff.sessionToken,
      report,
      decision,
      reason,
      note,
      replacement,
      erase,
      coarsen,
    ])
    return rows[0]!
  } catch (error) {
    const { code, message } = error as { code?: string; message?: string }
    if (code === "42501") return { outcome: "refused", shop: null, changed: false }
    if (code === "22023")
      return {
        outcome:
          (["empty", "names_detail", "vague", "business_field"] as const).find(
            (named) => named === message,
          ) ?? "invalid",
        shop: null,
        changed: false,
      }
    throw error
  }
}

/** A field's label: the public form's, or an owner's contact field. */
export const fieldLabel = (field: ReportField) =>
  field in messages.report.fields
    ? messages.report.fields[field as keyof typeof messages.report.fields]
    : messages.owner.fields[field as keyof typeof messages.owner.fields]

/** "A detail is wrong or out of date · Website", "Owner proposal · Description", a problem report's kind, or an owner's request (ticket 49). */
export const reportKindLine = (r: Pick<StaffReport, "kind" | "field" | "owner">) =>
  r.field
    ? format(messages.admin.reports.kindLine, {
        kind: r.owner ? messages.admin.reports.ownerKind : messages.report.kinds[r.kind],
        field: fieldLabel(r.field),
      })
    : r.owner
      ? `${messages.admin.reports.ownerRequest}: ${messages.report.kinds[r.kind]}`
      : messages.report.kinds[r.kind]

// Ticket 47 (FR-052): a removal or privacy request's temporary suppression and its decision notice (migration 0021).
// Hiding, and the decision's own hide or restore, happen in the database, in one transaction each.

/** Hides the request's listing while deciding: "done", "not_public" (hidden for another reason), or "conflict". */
export async function hideForRemoval(db: Db, staff: Account, report: string, reason: string) {
  try {
    const { rows } = await db.query<{ outcome: "done" | "not_public" | "conflict" }>(
      "select public.hide_for_removal($1, $2, $3, $4) as outcome",
      [staff.userId, staff.sessionToken, report, reason],
    )
    return rows[0]!.outcome
  } catch (error) {
    if ((error as { code?: string }).code === "42501") return "refused" as const
    throw error
  }
}

/** For a decided removal or privacy request: where the notice goes, and what it says; null for any other report. */
export async function removalNotice(db: Db, staff: Account, report: string) {
  const { rows } = await db.query<{
    email: string
    shopName: string
    status: Enum<"report_status">
    reason: string
    /** The one detail the request named (ticket 92), or null for the whole listing. */
    detail: PersonalDetail | null
  }>(
    `select email, shop_name as "shopName", status, reason, detail from public.removal_notice($1, $2, $3)`,
    [staff.userId, staff.sessionToken, report],
  )
  return rows[0] ?? null
}
