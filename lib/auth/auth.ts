import "server-only"

import { AsyncLocalStorage } from "node:async_hooks"
import { betterAuth } from "better-auth"
import { nextCookies } from "better-auth/next-js"
import { magicLink } from "better-auth/plugins"
import type pg from "pg"

/** Our cookies are `atlas.*` (`__Secure-atlas.*` on https). */
export const COOKIE_PREFIX = "atlas"

// Better Auth, self-hosted on our database (ticket 83, D-044, ADR-0008 §4). No HTTP handler is mounted: nothing outside
// this server can call Better Auth, so no public endpoint can mint a link or create an account (D-037). Our Server
// Actions call it only after Turnstile, validation and the rate limits. The magic-link plugin hands its token to
// `issueLinkToken`, and our code builds the link and sends the mail through our own transport (purpose-specific mail).

const outbox = new AsyncLocalStorage<{ token?: string }>()

/** Runs Better Auth's link request and returns the token it minted, without sending anything. */
export async function issueLinkToken(auth: Auth, email: string): Promise<string> {
  const box: { token?: string } = {}
  await outbox.run(box, () => auth.api.signInMagicLink({ body: { email }, headers: new Headers() }))
  if (!box.token) throw new Error("Better Auth minted no token")
  return box.token
}

export function createAuth(options: {
  pool: pg.Pool
  secret: string
  baseURL: string
  /** Server Actions set the session cookie through Next.js; tests run without it. */
  nextCookies: boolean
}) {
  return betterAuth({
    database: options.pool,
    secret: options.secret,
    baseURL: options.baseURL,
    emailAndPassword: { enabled: false },
    // Our limits (take_sign_in_slot, Turnstile) run before every call; Better Auth's own limiter only sees HTTP.
    rateLimit: { enabled: false },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    advanced: {
      database: { generateId: "uuid" },
      cookiePrefix: COOKIE_PREFIX,
      useSecureCookies: options.baseURL.startsWith("https:"),
    },
    plugins: [
      magicLink({
        expiresIn: 60 * 60, // "It expires in 60 minutes" (COPY §8)
        storeToken: "hashed", // the database never holds a usable link
        sendMagicLink: ({ token }) => {
          const box = outbox.getStore()
          if (!box) throw new Error("Magic links are sent only through issueLinkToken")
          box.token = token
        },
      }),
      ...(options.nextCookies ? [nextCookies()] : []),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>

let instance: Auth | undefined

/** The app's Better Auth, created on first use (it needs the runtime environment). */
export function auth(pool: () => pg.Pool): Auth {
  if (!instance) {
    const secret = process.env.BETTER_AUTH_SECRET
    const baseURL = process.env.NEXT_PUBLIC_SITE_URL
    if (!secret || !baseURL) throw new Error("Set BETTER_AUTH_SECRET and NEXT_PUBLIC_SITE_URL.")
    instance = createAuth({ pool: pool(), secret, baseURL, nextCookies: true })
  }
  return instance
}
