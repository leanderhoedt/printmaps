import "server-only"

import { createHmac } from "node:crypto"
import type { SupabaseClient } from "@supabase/supabase-js"

import type { CaptchaVerifier } from "@/lib/auth/captcha"
import type { Database } from "@/lib/db/supabase-types"
import { signInLinkMail } from "@/lib/mail/templates"
import type { MailTransport } from "@/lib/mail/transport"

// Requesting a sign-in link (ticket 07, FR-024, FR-047, docs/05; docs/AUTH.md). The answer is the same whether or not
// the address has an account. An unknown address gets an unconfirmed account through the same call, and that account is
// deleted again when the mail could not be sent. The link goes out through our own MailTransport, so "sent" is shown
// only after the transport accepts the mail.

export type SignInState =
  | { status: "idle" | "invalid" }
  | { status: "sent" | "send_failed" | "check_failed"; email: string }
  | { status: "rate_limited"; email: string; minutes: number }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** A plausible email address, trimmed and lower-cased, or null. Supabase Auth checks it again. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const email = raw.trim().toLowerCase()
  return email.length <= 254 && EMAIL.test(email) ? email : null
}

export type SignInDeps = {
  admin: SupabaseClient<Database> // service role: creates links and accounts, counts requests (D-037)
  transport: MailTransport
  siteUrl: string | undefined
  hmacSecret: string | undefined // ABUSE_HMAC_SECRET: rate-limit keys are fingerprints, not addresses (FR-051.1)
  captcha: CaptchaVerifier // Turnstile, checked before anything is counted, created or sent (D-037)
}

export async function requestSignInLink(
  input: { email: unknown; captchaToken: unknown },
  ip: string,
  deps: SignInDeps,
): Promise<SignInState> {
  const email = normalizeEmail(input.email)
  if (!email) return { status: "invalid" }
  if (!(await deps.captcha.verify(input.captchaToken, ip))) return { status: "check_failed", email }
  // Fail closed, and say so. The log names the step and the error for operations, never the address.
  const failed = (step: string, reason?: string) => {
    console.error(`Sign-in link not sent (${step})${reason ? `: ${reason}` : ""}`)
    return { status: "send_failed", email } as const
  }
  let callback: URL
  try {
    callback = new URL("/auth/callback", deps.siteUrl)
  } catch {
    return failed("NEXT_PUBLIC_SITE_URL is missing or not a URL")
  }
  if (!deps.hmacSecret) return failed("ABUSE_HMAC_SECRET is missing")
  const key = (value: string) => createHmac("sha256", deps.hmacSecret!).update(value).digest("hex")
  const slot = await deps.admin.rpc("take_sign_in_slot", {
    email_key: key(`email:${email}`),
    ip_key: key(`ip:${ip}`),
  })
  if (slot.error || slot.data === null) return failed("rate limit", slot.error?.message)
  if (slot.data > 0) return { status: "rate_limited", email, minutes: Math.ceil(slot.data / 60) }

  const started = Date.now() - 5_000 // allows for clock skew between this server and Supabase
  const link = await deps.admin.auth.admin.generateLink({ type: "magiclink", email })
  if (link.error) return failed("link", link.error.message)
  const { hashed_token, verification_type } = link.data.properties
  callback.searchParams.set("token_hash", hashed_token)
  callback.searchParams.set("type", verification_type) // "magiclink", or "signup" for a new address
  callback.searchParams.set("email", email) // shown on the confirm page, and checked against the verified user
  const sent = await deps.transport.send(signInLinkMail(email, callback.href))
  if (sent.ok) return { status: "sent", email }
  // Nothing was sent: an account made by this request goes again, so an address nobody used leaves no account. An
  // older unconfirmed account (an invitation, say) stays.
  const { user } = link.data
  if (verification_type === "signup" && Date.parse(user.created_at) >= started)
    await deps.admin.auth.admin.deleteUser(user.id)
  return failed("mail", sent.reason)
}
