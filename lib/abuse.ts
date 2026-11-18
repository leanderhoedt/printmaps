import { createHmac } from "node:crypto"

import type { Db } from "@/lib/db/pool"

// Abuse limits (ticket 07, FR-051.1, docs/AUTH.md "Rate limits"): one rule for who the client is and one for how a
// value is stored, shared by sign-in, nominations, reports and staff codes.

/**
 * The client's address for the rate limits (ticket 64, finding F2). With CLIENT_IP_HEADER set, the hosting platform's
 * own client-address header (for example `x-vercel-forwarded-for` or `cf-connecting-ip`), which the platform writes
 * itself: set it behind more than one proxy, or the last entry below is a proxy shared by everyone. Otherwise the last
 * x-forwarded-for entry, the address the nearest proxy saw: a client can put any entries before it, never that one
 * behind a proxy that appends or overwrites (Vercel overwrites). The first entry, used before, let a client pick its own
 * key. Without the header, all requests share one bucket.
 */
export function clientIp(headers: Headers, env: Record<string, string | undefined> = process.env) {
  try {
    return (
      (env.CLIENT_IP_HEADER
        ? headers.get(env.CLIENT_IP_HEADER)?.trim()
        : headers.get("x-forwarded-for")?.split(",").at(-1)?.trim()) || "unknown"
    )
  } catch {
    return "unknown" // an invalid header name (the deployment check refuses one)
  }
}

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
