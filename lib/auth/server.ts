import "server-only"

import { headers } from "next/headers"
import { connection } from "next/server"

import { authDb } from "@/lib/db/pool"

import { auth } from "./auth"

// Owner and staff sessions (tickets 07 and 83, FR-024, docs/03 "Authentication", ADR-0008): Better Auth database
// sessions in httpOnly cookies (`atlas.session_token`, `Secure` on https). Every check reads the session from the
// database through Better Auth, so sign-out and revocation take effect at once; no claim from the browser is trusted.

/** The app's Better Auth instance (atlas_auth, schema auth). */
export const appAuth = () => auth(authDb)

export type VerifiedUser = { id: string; email: string }

/** The signed-in account with its session's token, which the database checks itself (claims, ticket 33), or null. */
export async function accountSession(): Promise<(VerifiedUser & { sessionToken: string }) | null> {
  await connection() // request time, never prerendered
  const session = await appAuth().api.getSession({ headers: await headers() })
  return session
    ? { id: session.user.id, email: session.user.email, sessionToken: session.session.token }
    : null
}

/** The signed-in user, verified against the session table, or null. */
export async function verifiedUser(): Promise<VerifiedUser | null> {
  await connection() // request time, never prerendered
  const session = await appAuth().api.getSession({ headers: await headers() })
  return session ? { id: session.user.id, email: session.user.email } : null
}
