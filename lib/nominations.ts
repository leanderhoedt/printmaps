import "server-only"

import { z } from "zod"

import { fingerprint } from "@/lib/abuse"
import { recordEvent } from "@/lib/activity"
import { normalizeEmail } from "@/lib/auth/sign-in"
import type { Db } from "@/lib/db/pool"
import { safeExternalUrl } from "@/lib/external-link"
import { nominationReceivedMail } from "@/lib/mail/templates"
import type { MailTransport } from "@/lib/mail/transport"
import { messages } from "@/lib/messages"
import { readGazetteer, type GazetteerPlace } from "@/lib/gazetteer"
import { normalize, resolvePlace } from "@/lib/places"

// Public shop nominations (ticket 26, FR-020/AM-17, FR-022, FR-023, D-024, D-040). Anyone may suggest a shop without an
// account. Nothing becomes public: a nomination waits for an editor (ticket 32), and submitter data is never shown.
// Fuzzy duplicate signals (similar names, proximity, country) are ticket 37; here, an exact name in the same place or
// the same website host. Reads go through atlas_public, as any visitor reads; atlas_app only writes the private
// tables and counts requests (ADR-0007 §1, ADR-0008).

export type NominationInput = {
  name: string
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

/**
 * A plain public http(s) address on a named host: the last label is letters or punycode, so no IP literal (in any
 * notation the URL parser accepts) and no single-label name, and it is not a local or internal name. A name that
 * resolves to a private address is caught where the website is fetched (ticket 37), not here.
 */
const isPublicWebsite = (raw: string) => {
  const url = safeExternalUrl(raw)
  if (!url || url.length > 2048) return false
  const host = new URL(url).hostname
  return (
    /\.(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(host) &&
    !/\.(?:localhost|local|internal|lan|home|corp|arpa)$/.test(host)
  )
}
// Hosts many unrelated shops share: the same host there says nothing (ticket 37 compares canonical URLs).
const SHARED_HOSTS = new Set([
  "facebook.com",
  "m.facebook.com",
  "instagram.com",
  "linkedin.com",
  "google.com",
  "goo.gl",
  "maps.app.goo.gl",
  "linktr.ee",
  "x.com",
  "twitter.com",
  "tiktok.com",
  "youtube.com",
])
/** Characters as Postgres counts them (code points), so the checks here match the table's. */
const length = (value: string) => [...value].length
/** The host of a website, without "www.", for comparing addresses. */
const hostOf = (raw: string | null) => {
  try {
    return raw ? new URL(raw).hostname.replace(/^www\./, "") : ""
  } catch {
    return ""
  }
}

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

let cached: { at: number; places: GazetteerPlace[] } | undefined

/** The gazetteer, kept for 10 minutes, so posts that fail validation (before the rate limit) never reach the database. */
// ponytail: one copy per server instance; the gazetteer changes only with a sync (ticket 21), so a short TTL is enough.
async function gazetteer(db: Db) {
  if (cached && Date.now() - cached.at < 600_000) return cached.places
  const places = await readGazetteer(db)
  if (places) cached = { at: Date.now(), places }
  return places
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
    console.error(`Nomination not saved (${step})`)
    return { status: "failed", input } as const
  }

  const places = await gazetteer(deps.publicDb)
  if (!places) return failed("gazetteer")
  const resolved = input.place ? resolvePlace(input.place, places) : { suggestions: [] }
  const place = places.find((p) => p.slug === resolved.place)
  if (!place && !errors.place) {
    const names = resolved.suggestions
      .map((slug) => places.find((p) => p.slug === slug)?.name_en)
      .filter(Boolean)
      .slice(0, 5)
    errors.place = names.length ? `${t.placeAmbiguous} ${names.join(", ")}.` : t.place
  }
  if (Object.keys(errors).length || !place) return { status: "invalid", errors, input }
  const website = input.website ? safeExternalUrl(input.website) : null
  const email = input.email ? normalizeEmail(input.email) : null

  const nameKey = normalize(input.name)
  // The duplicate hint names published listings only (FR-020, FR-049): the same name in the same place, or the same
  // website host anywhere. The visitor decides: "it's a different shop" sends it, and the editor sees which listing the
  // hint named. A changed name or website that matches another listing shows the hint again. Public data, so the check
  // comes before the rate limit and the hint costs no attempt.
  // ponytail: by place name, which two municipalities can share; ticket 37 adds proximity.
  const host = hostOf(website)
  type Listed = { id: string; name: string; slug: string; website: string | null }
  let sameName: Listed[], sameSite: Listed[]
  try {
    ;[sameName, sameSite] = await Promise.all([
      deps.publicDb
        .query<Listed>(
          "select id, name, slug, website from public.public_shops where place_name = $1",
          [place.name_en],
        )
        .then((r) => r.rows),
      host && !SHARED_HOSTS.has(host)
        ? deps.publicDb
            .query<Listed>(
              "select id, name, slug, website from public.public_shops where website ilike $1",
              [`%${host}%`],
            )
            .then((r) => r.rows)
        : [],
    ])
  } catch {
    return failed("duplicate check")
  }
  const same =
    sameName.find((shop) => normalize(shop.name) === nameKey) ??
    sameSite.find((shop) => hostOf(shop.website) === host)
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
  // whether they are the same shop (FR-022; ticket 37 adds fuzzy signals). The visitor sees the same thank-you.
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
    .catch(() => console.error("Nomination audit event not written"))

  if (input.notify && email) {
    // The nomination is in; the acknowledgement mail is best effort, and the page never claims it was sent. It carries
    // nothing the visitor typed, and each address (without a +tag) gets at most 5 an hour from any number of clients,
    // so the form cannot fill someone else's inbox.
    const notSent = (step: string) => console.error(`Nomination acknowledgement not sent (${step})`)
    const mailbox = email.replace(/\+[^@]*@/, "@")
    const consent = await deps.db
      .query(
        "insert into public.consents (submission_id, purpose, email) values ($1, 'nomination_updates', $2)",
        [createdId, email],
      )
      .then(() => true)
      .catch(() => false)
    const recipient = consent
      ? await deps.db
          .query<{ wait: number }>("select public.take_nomination_slot($1) as wait", [
            fingerprint(secret, `mail:${mailbox}`),
          ])
          .then((r) => r.rows[0]?.wait ?? null)
          .catch(() => null)
      : null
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
