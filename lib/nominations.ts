import "server-only"

import { z } from "zod"

import { fingerprint, recipientSlot } from "@/lib/abuse"
import { recordEvent } from "@/lib/activity"
import { normalizeEmail } from "@/lib/auth/sign-in"
import type { Db } from "@/lib/db/pool"
import { isPublicWebsite, safeExternalUrl } from "@/lib/external-link"
import { nominationReceivedMail } from "@/lib/mail/templates"
import type { MailTransport } from "@/lib/mail/transport"
import { format, messages } from "@/lib/messages"
import { listCountries } from "@/lib/countries"
import { withPlaces } from "@/lib/gazetteer"
import { findPlaceIn, labelOf, normalize, resolvePlace } from "@/lib/places"
import { report } from "@/lib/monitoring"

// Public shop nominations (ticket 26, FR-020/AM-17, FR-022, FR-023, D-024, D-040). Anyone may suggest a shop without an
// account. A country, if chosen, is where the place is read (geo-expansion ticket 08, ADR-0012 §6). Nothing becomes public: a nomination waits for an editor (ticket 32), and submitter data is never shown.
// Fuzzy duplicate signals (similar names, proximity, country) are ticket 37; here, an exact name in the same place or
// the same website host. Reads go through atlas_public, as any visitor reads; atlas_app only writes the private
// tables and counts requests (ADR-0007 §1, ADR-0008).

export type NominationInput = {
  name: string
  /** The country's code, or "" for none. */
  country: string
  place: string
  website: string
  identification: string
  context: string
  email: string
  notify: boolean
  confirmed: string // after the duplicate hint, "it's a different shop": the slug of the listing it named
  trap: string // honeypot: people never see or fill it
}
export type NominationField = "name" | "place" | "website" | "identification" | "context" | "email"
export type NominationState =
  | { status: "idle" }
  | { status: "invalid"; errors: Partial<Record<NominationField, string>>; input: NominationInput }
  | { status: "duplicate"; shop: { name: string; slug: string }; input: NominationInput }
  | { status: "rate_limited"; minutes: number; input: NominationInput }
  | { status: "failed"; input: NominationInput }
  | { status: "received"; shopName: string }

export type NominationDeps = {
  db: Db // atlas_app: the submissions tables are private (D-040)
  publicDb: Db // atlas_public: the gazetteer and published listings
  transport: MailTransport
  hmacSecret: string | undefined
}

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.trim() : "")

/** The form's fields, as plain trimmed text. */
export const nominationInput = (form: FormData): NominationInput => ({
  name: text(form.get("name")),
  country: text(form.get("country")),
  place: text(form.get("place")),
  website: text(form.get("website")),
  identification: text(form.get("identification")),
  context: text(form.get("context")),
  email: text(form.get("email")),
  notify: form.get("notify") === "on",
  confirmed: text(form.get("confirm_new")),
  trap: text(form.get("leave_blank")),
})

const t = messages.nominate.errors

/** Characters as Postgres counts them (code points), so the checks here match the table's. */
const length = (value: string) => [...value].length

// Field rules (docs/03: zod for every input). The two rules that join fields come after, so every error shows at once.
const fields = z.object({
  name: z
    .string()
    .max(120, t.name)
    .refine((v) => length(v) >= 2 && normalize(v) !== "", t.name),
  place: z.string().max(80, t.place),
  website: z
    .string()
    .max(300, t.website)
    .refine((v) => !v || isPublicWebsite(v), t.website),
  identification: z.string().max(1000, t.tooLong),
  context: z.string().max(2000, t.tooLong),
  email: z
    .string()
    .max(254, t.email)
    .refine((v) => !v || normalizeEmail(v) !== null, t.email),
  notify: z.boolean(),
})

/**
 * The typed place, and what to suggest when it names none or several. A chosen country (one the atlas has; anything else
 * is no choice) restricts it (geo-expansion ticket 08).
 */
async function readPlace(db: Db, input: NominationInput) {
  const country = input.country
    ? (await listCountries(db)).find((c) => c.code === input.country)
    : undefined
  const { value } = await withPlaces(db, (places) => {
    const found: { place?: string; suggestions: string[] } = !input.place
      ? { suggestions: [] }
      : country
        ? findPlaceIn(input.place, places, country.code)
        : resolvePlace(input.place, places)
    return {
      place: found.place ? places.place(found.place) : undefined,
      // Where each is (ticket 03): "Paris, Texas, United States", which the form also reads back as that place.
      names: found.suggestions.map((slug) => labelOf(slug, places)),
    }
  })
  return { ...value, country }
}

export async function submitNomination(
  input: NominationInput,
  ip: string,
  deps: NominationDeps,
): Promise<NominationState> {
  // A filled honeypot gets the normal thank-you and changes nothing, so a bot learns nothing.
  if (input.trap) return { status: "received", shopName: input.name.slice(0, 120) }

  const errors: Partial<Record<NominationField, string>> = {}
  const parsed = fields.safeParse(input)
  for (const issue of parsed.error?.issues ?? []) {
    const field = issue.path[0] as NominationField
    errors[field] ??= issue.message
  }
  if (!input.website && length(input.identification) < 10)
    errors.identification ??= t.identification
  if (input.notify && !input.email) errors.email ??= t.emailForUpdates

  // Fail closed, and say so. The log names the step for operations, never what the visitor typed.
  const failed = (step: string) => {
    report({ event: "nomination_not_saved", step })
    return { status: "failed", input } as const
  }

  // Ticket 02: one indexed lookup of the typed place (lookup_places) on every post that names one, valid or not, before
  // the rate limit like the duplicate check (public data). Until then a 10-minute copy of the gazetteer per server
  // instance answered without the database.
  const resolved = await readPlace(deps.publicDb, input).catch(() => null)
  if (!resolved) return failed("gazetteer")
  const { place, country } = resolved
  if (!place && !errors.place) {
    const names = resolved.names.slice(0, 5)
    errors.place = names.length
      ? `${t.placeAmbiguous} ${names.join(messages.lists.placeSeparator)}.`
      : country && input.place
        ? format(t.placeInCountry, { country: country.name })
        : t.place
  }
  if (Object.keys(errors).length || !place) return { status: "invalid", errors, input }
  const website = input.website ? safeExternalUrl(input.website) : null
  const email = input.email ? normalizeEmail(input.email) : null

  const nameKey = normalize(input.name)
  // The duplicate hint names published listings only (FR-020, FR-049): the same business name (legal forms aside) or
  // the same website host, in the same country (ticket 37, duplicate_hint). The visitor decides: "it's a different shop"
  // sends it, and the editor sees which listing the hint named and every candidate with its reasons. A changed name or
  // website that matches another listing shows the hint again. Public data, so the check comes before the rate limit
  // and the hint costs no attempt.
  let same: { id: string; name: string; slug: string } | undefined
  try {
    same = (
      await deps.publicDb.query<{ id: string; name: string; slug: string }>(
        "select id, name, slug from public.duplicate_hint($1, $2, $3)",
        [input.name, website, place.id],
      )
    ).rows[0]
  } catch {
    return failed("duplicate check")
  }
  if (same?.name && same.slug && same.slug !== input.confirmed)
    return { status: "duplicate", shop: { name: same.name, slug: same.slug }, input }

  const secret = deps.hmacSecret
  if (!secret) return failed("configuration")
  const slot = await deps.db
    .query<{ wait: number }>("select public.take_nomination_slot($1) as wait", [
      fingerprint(secret, `ip:${ip}`),
    ])
    .then((r) => r.rows[0]?.wait ?? null)
    .catch(() => null)
  if (slot === null) return failed("rate limit")
  if (slot > 0) return { status: "rate_limited", minutes: Math.ceil(slot / 60), input }

  // An earlier pending suggestion with the same name in the same place is linked, never merged: an editor decides
  // whether they are the same shop (FR-022). Published and other listings are the editor's candidates (ticket 37). The visitor sees the same thank-you.
  let createdId: string
  try {
    const earlier = await deps.db.query<{ id: string }>(
      `select id from public.submissions where place_id = $1 and name_key = $2 and status = 'pending'
       order by created_at limit 1`,
      [place.id, nameKey],
    )
    const created = await deps.db.query<{ id: string }>(
      `insert into public.submissions (shop_name, name_key, place_id, website, identification, context,
                                       possible_duplicate_of, hinted_shop_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [
        input.name,
        nameKey,
        place.id,
        website,
        input.identification || null,
        input.context || null,
        earlier.rows[0]?.id ?? null,
        same?.id ?? null,
      ],
    )
    createdId = created.rows[0]!.id
  } catch {
    return failed("insert")
  }
  // The audit trail (TEST-SEAMS S2): who sent it is unknown by design, so the actor is "public".
  await deps.db
    .query(
      "insert into public.audit_events (actor, action, details) values ('public', 'submission.created', $1)",
      [{ submission_id: createdId }],
    )
    .catch(() => report({ event: "audit_not_written", action: "nomination" }))

  if (input.notify && email) {
    // The nomination is in; the acknowledgement mail is best effort, and the page never claims it was sent. It carries
    // nothing the visitor typed, and each address gets at most 5 receipts an hour (recipientSlot).
    const notSent = (step: string) => report({ event: "nomination_receipt_not_sent", step })
    const consent = await deps.db
      .query(
        "insert into public.consents (submission_id, purpose, email) values ($1, 'nomination_updates', $2)",
        [createdId, email],
      )
      .then(() => true)
      .catch(() => false)
    const recipient = consent ? await recipientSlot(deps.db, secret, email) : null
    if (!consent) notSent("consent")
    else if (recipient === null) notSent("recipient limit check")
    else if (recipient !== 0) notSent("recipient limit")
    else {
      const sent = await deps.transport.send(nominationReceivedMail(email))
      if (!sent.ok) notSent(`transport: ${sent.reason}`)
    }
  }
  await recordEvent(deps.db, "nomination_submitted", "") // ticket 44: a count, nothing of the nomination
  return { status: "received", shopName: input.name }
}
