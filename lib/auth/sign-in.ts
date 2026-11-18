import "server-only"

import { fingerprint } from "@/lib/abuse"
import { issueLinkToken, type Auth } from "@/lib/auth/auth"
import type { CaptchaVerifier } from "@/lib/auth/captcha"
import { safeNext } from "@/lib/auth/redirect"
import type { Db } from "@/lib/db/pool"
import { signInLinkMail } from "@/lib/mail/templates"
import type { MailTransport } from "@/lib/mail/transport"
import { report } from "@/lib/monitoring"

// Requesting a sign-in link (ticket 07, FR-024, FR-047, docs/05; docs/AUTH.md; ported to Better Auth in ticket 83). The
// answer is the same whether or not the address has an account. No account exists until a link is confirmed, so a send
// that fails leaves nothing behind. The link goes out through our own MailTransport, so "sent" is shown only after the
// transport accepts the mail.

export type SignInState =
  | { status: "idle" | "invalid" }
  | { status: "sent" | "send_failed" | "check_failed"; email: string }
  | { status: "rate_limited"; email: string; minutes: number }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** A plausible email address, trimmed and lower-cased, or null. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const email = raw.trim().toLowerCase()
  return email.length <= 254 && EMAIL.test(email) ? email : null
}

export type SignInDeps = {
  auth: Auth // mints the one-time token (lib/auth/auth.ts); no public endpoint can (D-037)
  db: Db // atlas_app: counts requests (take_sign_in_slot)
  transport: MailTransport
  siteUrl: string | undefined
  hmacSecret: string | undefined // ABUSE_HMAC_SECRET: rate-limit keys are fingerprints, not addresses (FR-051.1)
  captcha: CaptchaVerifier // Turnstile, checked before anything is counted, created or sent (D-037)
}

export async function requestSignInLink(
  input: { email: unknown; captchaToken: unknown; next?: unknown },
  ip: string,
  deps: SignInDeps,
): Promise<SignInState> {
  const email = normalizeEmail(input.email)
  if (!email) return { status: "invalid" }
  if (!(await deps.captcha.verify(input.captchaToken, ip))) return { status: "check_failed", email }
  // Fail closed, and say so. The log names the step and the error for operations, never the address.
  const failed = (step: string, reason?: string) => {
    report({ event: "sign_in_link_not_sent", step, reason })
    return { status: "send_failed", email } as const
  }
  let callback: URL
  try {
    callback = new URL("/auth/callback", deps.siteUrl)
  } catch {
    return failed("NEXT_PUBLIC_SITE_URL is missing or not a URL")
  }
  if (!deps.hmacSecret) return failed("ABUSE_HMAC_SECRET is missing")
  const key = (value: string) => fingerprint(deps.hmacSecret!, value)
  const wait = await deps.db
    .query<{ wait: number }>("select public.take_sign_in_slot($1, $2) as wait", [
      key(`email:${email}`),
      key(`ip:${ip}`),
    ])
    .then((r) => r.rows[0]?.wait ?? null)
    .catch(() => null)
  if (wait === null) return failed("rate limit")
  if (wait > 0) return { status: "rate_limited", email, minutes: Math.ceil(wait / 60) }

  let token: string
  try {
    token = await issueLinkToken(deps.auth, email)
  } catch (error) {
    return failed("link", error instanceof Error ? error.name : undefined) // never the message: it can echo the address
  }
  callback.searchParams.set("token", token)
  callback.searchParams.set("email", email) // shown on the confirm page, and checked against the verified user
  // Where to continue after signing in (a claim, ticket 33): a same-site path only, checked again on the confirm page.
  const next = safeNext(input.next, "")
  if (next) callback.searchParams.set("next", next)
  const sent = await deps.transport.send(signInLinkMail(email, callback.href))
  // An unsent token is never used and expires within the hour; no account was made for it.
  return sent.ok ? { status: "sent", email } : failed("mail", sent.reason)
}

/**
 * Spends a link's token (the confirm button, a same-origin POST; a mail scanner's GET spends nothing) and returns the
 * signed-in user, or null for a wrong, used or expired token. Better Auth consumes the token atomically, so a replay
 * fails. The user must be the address the page showed, else the new session is ended again.
 */
export async function confirmSignInLink(
  auth: Auth,
  input: { token: unknown; email: unknown },
  headers: Headers,
): Promise<{ id: string; email: string } | null> {
  const email = normalizeEmail(input.email)
  if (typeof input.token !== "string" || !/^[A-Za-z0-9_-]{16,256}$/.test(input.token) || !email)
    return null
  try {
    const { response, headers: issued } = await auth.api.magicLinkVerify({
      query: { token: input.token },
      headers,
      returnHeaders: true,
    })
    if (response.user.email === email) return { id: response.user.id, email }
    // End the session this link just started (the request's own cookie names another, or none).
    const cookie = issued
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ")
    await auth.api.signOut({ headers: new Headers({ cookie }) }).catch(() => {})
    return null
  } catch {
    return null
  }
}
