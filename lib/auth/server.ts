import "server-only"

import { createServerClient, type CookieMethodsServer } from "@supabase/ssr"
import { cookies } from "next/headers"
import { connection } from "next/server"

import type { Database } from "@/lib/db/supabase-types"

// Owner sessions (ticket 07, FR-024, docs/03 "Authentication"): Supabase Auth with the session in httpOnly cookies.
// Authorisation reads the user that the Auth server verifies (`getUser`), never claims the client supplies. Proxy
// refreshes the session on the routes that read it (proxy.ts), because a Server Component cannot write cookies.

/** Cookie settings for the session: httpOnly, same-site, and secure whenever the site runs on https. */
export const sessionCookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https:"),
  path: "/",
})

/** A per-request Supabase client acting as the signed-in user (or anonymous), reading and writing the given cookies. */
export function sessionClient(cookieMethods: CookieMethodsServer) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key)
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (local: pnpm db:env).",
    )
  return createServerClient<Database>(url, key, {
    cookieOptions: sessionCookieOptions(),
    cookies: cookieMethods,
    global: { fetch: fetchWithTimeout }, // fail fast (ADR-0007 F8) instead of holding the request
  })
}

/** The session client for Server Components, Server Actions and Route Handlers. */
export async function authClient() {
  const store = await cookies()
  return sessionClient({
    getAll: () => store.getAll(),
    setAll: (list) => {
      try {
        for (const { name, value, options } of list) store.set(name, value, options)
      } catch {
        // A Server Component cannot set cookies; Proxy has already refreshed the session for this request.
      }
    },
  })
}

/** fetch with a 5-second limit, for the Auth and database clients of this ticket. */
export const fetchWithTimeout: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(5_000) })

export type VerifiedUser = { id: string; email: string }

/** The signed-in user as the Auth server verifies it, or null. */
export async function verifiedUser(): Promise<VerifiedUser | null> {
  // The token's expiry is checked against the clock: without this, Next.js reports `Date.now()` while prerendering.
  await connection()
  const { data, error } = await (await authClient()).auth.getUser()
  return error || !data.user ? null : { id: data.user.id, email: data.user.email ?? "" }
}
