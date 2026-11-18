import { createHmac } from "node:crypto"

import type { Db } from "@/lib/db/pool"

// Abuse limits (ticket 07, FR-051.1, docs/AUTH.md "Rate limits"): one rule for who the client is and one for how a
// value is stored, shared by sign-in, nominations, reports and staff codes.

/**
 * The client as the nearest proxy saw it: the last x-forwarded-for entry. A client can put any entries before it, never
 * that one (an appending proxy adds it; Vercel overwrites the header, leaving only it). Ticket 64, finding F2: the first
 * entry let a client behind an appending proxy pick its own rate-limit key. Without the header, all requests share one
 * bucket.
 */
export const clientIp = (headers: Headers) =>
  headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown"

/** A rate-limit key: HMAC-SHA-256 keyed with ABUSE_HMAC_SECRET, never the address or IP itself. */
export const fingerprint = (secret: string, value: string) =>
  createHmac("sha256", secret).update(value).digest("hex")

/**
 * Takes one of an address's 5 receipts an hour (the address without a +tag, shared by the nomination and report forms,
 * from any number of clients), so a form cannot fill someone else's inbox: 0 when the mail may go, otherwise the wait
 * in seconds, or null when the limit could not be checked.
 */
export const recipientSlot = (db: Db, secret: string, email: string) =>
  db
    .query<{ wait: number }>("select public.take_nomination_slot($1) as wait", [
      fingerprint(secret, `mail:${email.replace(/\+[^@]*@/, "@")}`),
    ])
    .then((r) => r.rows[0]?.wait ?? null)
    .catch(() => null)
