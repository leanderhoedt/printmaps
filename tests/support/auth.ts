import pg from "pg"

import { createAuth, issueLinkToken, type Auth } from "../../lib/auth/auth"

// Test-side Better Auth (tickets 83, 84): the app's own configuration on atlas_auth, without Next.js cookies.
export function testAuth() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL_AUTH, max: 2 })
  const auth = createAuth({
    pool,
    secret: process.env.BETTER_AUTH_SECRET!,
    baseURL: "http://localhost:3000",
    nextCookies: false,
  })
  return { auth, end: () => pool.end() }
}

/** Signs in with a one-time link, as people do; returns request headers that carry the session cookie. */
export async function signIn(auth: Auth, email: string) {
  const token = await issueLinkToken(auth, email)
  const { headers } = await auth.api.magicLinkVerify({
    query: { token },
    headers: new Headers(),
    returnHeaders: true,
  })
  return new Headers({
    cookie: headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; "),
  })
}
