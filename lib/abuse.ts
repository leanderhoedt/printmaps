import { createHmac } from "node:crypto"

// Abuse limits (ticket 07, FR-051.1, docs/AUTH.md "Rate limits"): one rule for who the client is and one for how a
// value is stored, shared by sign-in, nominations and staff codes.

/**
 * The client as the hosting platform saw it: the first x-forwarded-for entry (Vercel overwrites the header). Without
 * it, all requests share one bucket.
 */
export const clientIp = (headers: Headers) =>
  headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"

/** A rate-limit key: HMAC-SHA-256 keyed with ABUSE_HMAC_SECRET, never the address or IP itself. */
export const fingerprint = (secret: string, value: string) =>
  createHmac("sha256", secret).update(value).digest("hex")
