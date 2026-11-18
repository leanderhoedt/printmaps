import "server-only"

import { getSessionCookie } from "better-auth/cookies"
import { headers as requestHeaders } from "next/headers"
import { notFound, redirect } from "next/navigation"
import { connection } from "next/server"

import { fingerprint } from "@/lib/abuse"
import { appDb, type Db } from "@/lib/db/pool"

import { COOKIE_PREFIX, type Auth } from "./auth"
import { appAuth } from "./server"
import { staffAccess, type StaffAccess } from "./staff-access"
import { verifyTotp } from "./totp"
import { report } from "@/lib/monitoring"

// The server's staff check (tickets 16 and 84, FR-053.2–5, D-043, D-046, ADR-0008). Every /admin page, Server Action
// and Proxy decision reads it. The session comes from Better Auth's session table (revocation is immediate); roles,
// the registered factor and this session's step-up come from our own tables through atlas_app. Metadata never counts.

export type StaffFactor = {
  id: string
  secretCiphertext: string
  createdAt: string
  registeredAt: string | null
  lastUsedStep: number | null
}

export type StaffSession = {
  /** "unavailable": the session or the staff tables could not be read (D-046: 503 for verified staff and monitoring). */
  access: StaffAccess | { status: "unavailable" }
  user: { id: string; email: string } | null
  sessionId: string | null
  /** The session's secret token, which the database checks before a listing change (migration 0009). Server only. */
  sessionToken: string | null
  /** The account's factor: registered, or a set-up in progress (registeredAt null). One per account. */
  factor: StaffFactor | null
}

const SIGNED_OUT: StaffSession = {
  access: { status: "signed_out" },
  user: null,
  sessionId: null,
  sessionToken: null,
  factor: null,
}
const UNAVAILABLE: StaffSession = { ...SIGNED_OUT, access: { status: "unavailable" } }

/** The staff decision for the session in these request headers. `now` is in seconds. */
export async function readStaffSession(
  auth: Auth,
  db: Db,
  headers: Headers,
  now = Date.now() / 1000,
): Promise<StaffSession> {
  // Without a session cookie there is nothing to look up, so the database's state cannot change the answer: the
  // ordinary 404, never the outage's 503 (D-046). Better Auth would otherwise check its schema first.
  if (!getSessionCookie(headers, { cookiePrefix: COOKIE_PREFIX })) return SIGNED_OUT
  let session: Awaited<ReturnType<Auth["api"]["getSession"]>>
  try {
    session = await auth.api.getSession({ headers })
  } catch (error) {
    report({
      event: "staff_check_failed",
      step: "session",
      detail: error instanceof Error ? error.message : String(error),
    })
    return UNAVAILABLE
  }
  if (!session) return SIGNED_OUT
  const user = { id: session.user.id, email: session.user.email }
  try {
    const [roles, factors, stepUps] = await Promise.all([
      db.query<{ role: string }>("select role from public.role_assignments where user_id = $1", [
        user.id,
      ]),
      db.query<StaffFactor>(
        `select id, secret_ciphertext as "secretCiphertext", created_at as "createdAt",
                registered_at as "registeredAt", last_used_step as "lastUsedStep"
         from public.staff_factors where user_id = $1`,
        [user.id],
      ),
      db.query("select 1 from public.staff_step_ups where session_id = $1 and user_id = $2", [
        session.session.id,
        user.id,
      ]),
    ])
    const factor = factors.rows[0] ?? null
    return {
      user,
      sessionId: session.session.id,
      sessionToken: session.session.token,
      factor,
      access: staffAccess(
        {
          userId: user.id,
          roles: roles.rows.map((r) => r.role),
          hasRegisteredFactor: factor?.registeredAt != null,
          signedInAt: new Date(session.session.createdAt).getTime() / 1000,
          steppedUp: stepUps.rows.length > 0,
        },
        now,
      ),
    }
  } catch (error) {
    report({
      event: "staff_check_failed",
      step: "staff tables",
      detail: error instanceof Error ? error.message : String(error),
    })
    return {
      ...UNAVAILABLE,
      user,
      sessionId: session.session.id,
      sessionToken: session.session.token,
    }
  }
}

/**
 * Checks a code against the factor and records its step in the same statement, so a code works once: a replay, or two
 * requests racing with one code, finds the step already used (FR-053.4).
 */
export async function spendCode(
  db: Db,
  factor: Pick<StaffFactor, "id" | "lastUsedStep">,
  secret: string,
  code: string,
  now = Date.now(),
) {
  const step = verifyTotp(secret, code, now, factor.lastUsedStep)
  if (step === null) return false
  const { rowCount } = await db.query(
    `update public.staff_factors set last_used_step = $2
     where id = $1 and (last_used_step is null or last_used_step < $2)`,
    [factor.id, step],
  )
  return rowCount === 1
}

/** The staff decision for this request's session (Server Components and Server Actions). */
export async function staffSession() {
  await connection() // the decision reads the clock: request time, never prerendered
  return readStaffSession(appAuth(), appDb(), await requestHeaders())
}

/**
 * For an /admin page that needs the full staff decision: the allowed session and the actor the database checks, or the
 * page's answer. Proxy has answered first (503, 404 or 403); these hold if it ever did not.
 */
export async function staffPage() {
  const { access, user, sessionToken } = await staffSession()
  if (access.status === "unavailable") throw new Error("The staff check is unavailable")
  if (access.status === "needs_mfa") redirect("/admin/mfa")
  if (access.status !== "allowed" || !user || !sessionToken) notFound()
  return { access, user, actor: { userId: user.id, sessionToken } }
}

/**
 * One staff code attempt (FR-053, ticket 16): five an hour per account and twenty per client address, through the
 * sign-in limiter with keys of their own. False when the attempt is refused. Ticket 64 (G9) tests it.
 */
export async function takeMfaAttempt(db: Db, secret: string, userId: string, ip: string) {
  const key = (v: string) => fingerprint(secret, v)
  const { rows } = await db.query<{ wait: number }>(
    "select public.take_sign_in_slot($1, $2) as wait",
    [key(`mfa:${userId}`), key(`mfa-ip:${ip}`)],
  )
  return rows[0]?.wait === 0
}
