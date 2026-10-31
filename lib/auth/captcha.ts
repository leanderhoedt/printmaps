import "server-only"

import { demoModeProblem, isDemoMode } from "@/lib/demo-mode"

// Bot protection for our own sign-in form (D-037, docs/AUTH.md). Cloudflare Turnstile: the browser widget yields a
// token, and the server checks it with Cloudflare's siteverify API before any account, link or mail exists. A CAPTCHA
// slows automated abuse; it does not make account enumeration impossible.

export type CaptchaVerifier = { verify(token: unknown, ip: string): Promise<boolean> }

export const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

/**
 * Checks a Turnstile token with Cloudflare (or a test server at `url`). The token must have been solved on our own
 * site (`hostname`), so a widget that also allows other hostnames cannot mint tokens for production. Fails closed on any
 * error, timeout or mismatch.
 */
export class TurnstileVerifier implements CaptchaVerifier {
  constructor(
    private readonly secret: string,
    private readonly hostname: string,
    private readonly url = TURNSTILE_VERIFY_URL,
    private readonly timeoutMs = 5_000,
  ) {}

  async verify(token: unknown, ip: string): Promise<boolean> {
    if (typeof token !== "string" || !token || token.length > 2048) return false
    try {
      const body = new URLSearchParams({ secret: this.secret, response: token })
      if (ip !== "unknown") body.set("remoteip", ip)
      const response = await fetch(this.url, {
        method: "POST",
        body,
        signal: AbortSignal.timeout(this.timeoutMs),
      })
      if (!response.ok) return false
      const result = (await response.json()) as { success?: unknown; hostname?: unknown }
      return result.success === true && result.hostname === this.hostname
    } catch {
      return false
    }
  }
}

const hostOf = (url: string | undefined) => {
  try {
    return new URL(url ?? "").hostname
  } catch {
    return ""
  }
}

/**
 * The configured verifier: Turnstile when TURNSTILE_SECRET_KEY is set. Without it, the check is skipped only in the
 * labelled local demo: DEMO_MODE=true with a local site and a local database, read at request time (lib/demo-mode.ts).
 * Anywhere else every request fails closed.
 */
export function captchaVerifier(
  env: Record<string, string | undefined> = process.env,
): CaptchaVerifier {
  if (env.TURNSTILE_SECRET_KEY)
    return new TurnstileVerifier(env.TURNSTILE_SECRET_KEY, hostOf(env.NEXT_PUBLIC_SITE_URL))
  if (isDemoMode(env.DEMO_MODE) && !demoModeProblem(env)) return { verify: async () => true }
  return { verify: async () => false }
}
