import pg from "pg"
import postgres from "postgres"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { createAuth } from "../../lib/auth/auth"
import { open, seal } from "../../lib/auth/secret-box"
import { readStaffSession, spendCode } from "../../lib/auth/staff"
import { issueSetupCode, listRoles, resetMfa } from "../../scripts/roles"
import { signIn, testAuth } from "../support/auth"
import { testDb } from "../support/db"
import { removeStaffAccounts, runPrefix, staffUser } from "../support/staff-session"
import { FIXTURE_TOTP_SECRET, totp } from "../support/totp"

// Tickets 16 and 84 on Better Auth (FR-053.3–7, D-043, D-046, TEST-SEAMS S4, scenario 16): real sessions for accounts of
// this file's own (an editor and a stranger without a factor, an admin with its own sealed factor), never the seeded
// ones' security fixtures; the seeded admin's sealed factor (db/seed.sql, scripts/db.ts) is only read. The enrolment
// and challenge Server Actions are exercised end to end in tests/e2e/admin.spec.ts; here, the rules they rely on.
const db = testDb()
const { auth, end } = testAuth()
const operator = postgres(process.env.DATABASE_URL_OPERATOR!, { max: 1, onnotice: () => {} })
const KEY = process.env.MFA_ENCRYPTION_KEY!
const SEEDED_ADMIN = "c0000000-0000-4000-8000-000000000001"
const PREFIX = runPrefix("t16")
let EDITOR = "",
  EDITOR_EMAIL = ""
let STRANGER = "",
  STRANGER_EMAIL = ""
let ADMIN = "",
  ADMIN_EMAIL = ""
const read = (headers: Headers, now?: number) => readStaffSession(auth, db.pools.app, headers, now)
const sessionIdOf = async (headers: Headers) => (await auth.api.getSession({ headers }))!.session.id

/** What the enrolment action does once the first code is right: the pending factor, registered with the set-up code. */
async function enrolAndRegister(userId: string, setupCode: string) {
  const [factor] = await db.asApp<{ id: string }>(
    "insert into public.staff_factors (user_id, secret_ciphertext) values ($1, $2) returning id",
    [userId, seal("JBSWY3DPEHPK3PXP", KEY)],
  )
  const [result] = await db.asApp<{ ok: boolean }>(
    "select public.register_staff_factor($1, $2, $3) as ok",
    [userId, setupCode, factor!.id],
  )
  return { factorId: factor!.id, registered: result!.ok }
}
const stepUp = (sessionId: string, userId: string, factorId: string) =>
  db.asApp(
    "insert into public.staff_step_ups (session_id, user_id, factor_id) values ($1, $2, $3)",
    [sessionId, userId, factorId],
  )

beforeAll(async () => {
  ;({ userId: EDITOR, email: EDITOR_EMAIL } = await staffUser(db, PREFIX, "editor"))
  ;({ userId: STRANGER, email: STRANGER_EMAIL } = await staffUser(db, PREFIX, null))
  ;({ userId: ADMIN, email: ADMIN_EMAIL } = await staffUser(db, PREFIX, "admin"))
  // The admin's own registered factor, sealed with this environment's key, as the seeded admin's.
  await db.asAdmin(
    "insert into public.staff_factors (user_id, secret_ciphertext, registered_at) values ($1, $2, now())",
    [ADMIN, seal(FIXTURE_TOTP_SECRET, KEY)],
  )
})

afterAll(async () => {
  await removeStaffAccounts(db) // their factors, codes, sessions and step-ups go with them
  await operator.end()
  await end()
  await db.end()
})

describe("staff sessions and MFA (S4)", () => {
  it("an editor's factor counts once registered with the set-up code, and only the stepped-up session is let in", async () => {
    await db.asAdmin("delete from public.staff_factors where user_id = $1", [EDITOR])
    const code = await issueSetupCode(operator, EDITOR_EMAIL, "test")
    const editor = await signIn(auth, EDITOR_EMAIL)
    expect((await read(editor)).access).toEqual({ status: "needs_mfa", enrolled: false })
    expect((await enrolAndRegister(EDITOR, "WRNG-WRNG-WRNG")).registered).toBe(false)
    await db.asApp(
      "delete from public.staff_factors where user_id = $1 and registered_at is null",
      [EDITOR],
    )
    const { factorId, registered } = await enrolAndRegister(EDITOR, code)
    expect(registered).toBe(true)
    // Registered, but this session has not entered a code yet.
    expect((await read(editor)).access).toEqual({ status: "needs_mfa", enrolled: true })
    await stepUp(await sessionIdOf(editor), EDITOR, factorId)
    expect((await read(editor)).access).toMatchObject({ status: "allowed", roles: ["editor"] })
    // A second session of the same account (another browser, a stolen cookie) is not stepped up.
    const other = await signIn(auth, EDITOR_EMAIL)
    expect((await read(other)).access).toEqual({ status: "needs_mfa", enrolled: true })
    // Signing out ends the session and its step-up.
    await auth.api.signOut({ headers: editor })
    expect((await read(editor)).access).toEqual({ status: "signed_out" })
  })

  it("a code works once, even when two requests race with it or one replays an old step (FR-053.4)", async () => {
    await db.asAdmin("delete from public.staff_factors where user_id = $1", [EDITOR])
    const { factorId } = await enrolAndRegister(
      EDITOR,
      await issueSetupCode(operator, EDITOR_EMAIL, "test"),
    )
    const factor = { id: factorId, lastUsedStep: null }
    const code = totp("JBSWY3DPEHPK3PXP")
    const raced = await Promise.all([
      spendCode(db.pools.app, factor, "JBSWY3DPEHPK3PXP", code),
      spendCode(db.pools.app, factor, "JBSWY3DPEHPK3PXP", code),
    ])
    expect(raced.sort()).toEqual([false, true])
    // A request that read the factor before the code was used still cannot use it again.
    expect(await spendCode(db.pools.app, factor, "JBSWY3DPEHPK3PXP", code)).toBe(false)
  })

  it("the fixture admin's factor is sealed with this environment's key and holds the fixture secret", async () => {
    const [factor] = await db.asAdmin<{ secret_ciphertext: string; registered_at: string }>(
      "select secret_ciphertext, registered_at from public.staff_factors where user_id = $1",
      [SEEDED_ADMIN],
    )
    expect(factor!.secret_ciphertext).not.toContain(FIXTURE_TOTP_SECRET)
    expect(open(factor!.secret_ciphertext, KEY)).toBe(FIXTURE_TOTP_SECRET)
    expect(factor!.registered_at).not.toBeNull()
  })

  it("the admin session ends 12 hours after sign-in (FR-053.5)", async () => {
    const admin = await signIn(auth, ADMIN_EMAIL)
    const [factor] = await db.asAdmin<{ id: string }>(
      "select id from public.staff_factors where user_id = $1",
      [ADMIN],
    )
    await stepUp(await sessionIdOf(admin), ADMIN, factor!.id)
    const now = Date.now() / 1000
    const { access } = await read(admin, now)
    expect(access).toMatchObject({ status: "allowed", roles: ["admin"] })
    expect(access.status === "allowed" && access.expiresAt - now).toBeGreaterThan(12 * 3600 - 60)
    expect((await read(admin, now + 12 * 3600 + 60)).access).toEqual({ status: "expired" })
  })

  it("a factor confers nothing without a role, and no app role can grant one", async () => {
    const stranger = await signIn(auth, STRANGER_EMAIL)
    const code = await issueSetupCode(operator, STRANGER_EMAIL, "test")
    const { factorId } = await enrolAndRegister(STRANGER, code)
    await stepUp(await sessionIdOf(stranger), STRANGER, factorId)
    expect((await read(stranger)).access).toEqual({ status: "no_role" })
    await expect(
      db.asApp(
        "insert into public.role_assignments (user_id, role, granted_by) values ($1, 'admin', 'self')",
        [STRANGER],
      ),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("lost factor: `pnpm roles reset-mfa` removes the factor, ends every session at once, audits and issues a new code", async () => {
    await db.asAdmin("delete from public.staff_factors where user_id = $1", [EDITOR])
    const editor = await signIn(auth, EDITOR_EMAIL)
    const { factorId } = await enrolAndRegister(
      EDITOR,
      await issueSetupCode(operator, EDITOR_EMAIL, "test"),
    )
    await stepUp(await sessionIdOf(editor), EDITOR, factorId)
    expect((await listRoles(operator)).find((r) => r.email === EDITOR_EMAIL)).toMatchObject({
      role: "editor",
      mfa: true,
    })
    const reset = await resetMfa(operator, EDITOR_EMAIL.toUpperCase(), "operator")
    expect(reset.factors).toBe(1)
    expect(reset.code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/)
    expect((await read(editor)).access).toEqual({ status: "signed_out" })
    expect((await listRoles(operator)).find((r) => r.email === EDITOR_EMAIL)?.mfa).toBe(false)
    const events = await db.asAdmin<{ action: string }>(
      `select action from public.audit_events where subject_user = $1 and actor = 'operator' order by id`,
      [EDITOR],
    )
    expect(events.map((e) => e.action)).toEqual(
      expect.arrayContaining(["mfa.removed", "mfa.reset", "mfa.setup_code_issued"]),
    )
    await expect(resetMfa(operator, "nobody@fixtures.example.test", "operator")).rejects.toThrow(
      /No account/,
    )
  })

  it("D-046: when the staff tables cannot be read, a verified session is 'unavailable', never a missing page", async () => {
    const admin = await signIn(auth, ADMIN_EMAIL)
    const broken = new pg.Pool({ connectionString: "postgres://nobody:x@127.0.0.1:9/atlas" })
    try {
      expect((await readStaffSession(auth, broken, admin)).access).toEqual({
        status: "unavailable",
      })
    } finally {
      await broken.end()
    }
    expect((await read(new Headers())).access).toEqual({ status: "signed_out" })
  })

  it("D-046: during an outage a request without a session still gets the ordinary 404, not the 503", async () => {
    const broken = new pg.Pool({ connectionString: "postgres://nobody:x@127.0.0.1:9/atlas" })
    const down = createAuth({
      pool: broken,
      secret: process.env.BETTER_AUTH_SECRET!,
      baseURL: "http://localhost:3000",
      nextCookies: false,
    })
    try {
      expect((await readStaffSession(down, broken, new Headers())).access).toEqual({
        status: "signed_out",
      })
      const admin = await signIn(auth, ADMIN_EMAIL)
      expect((await readStaffSession(down, broken, admin)).access).toEqual({
        status: "unavailable",
      })
    } finally {
      await broken.end()
    }
  })
})

// Ticket 64, gap test G9 (FR-053; docs/05 A2): staff codes are rate-limited per account and per client address.
describe("staff code attempts (G9)", () => {
  it("refuses a sixth code in an hour for one account, even the right one, and a twenty-first from one address", async () => {
    const { takeMfaAttempt } = await import("../../lib/auth/staff")
    const secret = "g9-test-secret-of-at-least-thirty-two-chars"
    const run = `g9-${Date.now()}`
    const db = testDb()
    const app = db.pools.app
    const keys: string[] = []
    const { fingerprint } = await import("../../lib/abuse")
    try {
      const results: boolean[] = []
      for (let i = 0; i < 6; i++)
        results.push(await takeMfaAttempt(app, secret, `${run}-a`, `${run}-ip1`))
      expect(results).toEqual([true, true, true, true, true, false])
      const fromOneAddress: boolean[] = []
      for (let i = 0; i < 21; i++)
        fromOneAddress.push(await takeMfaAttempt(app, secret, `${run}-u${i}`, `${run}-ip2`))
      expect(fromOneAddress.slice(0, 20).every(Boolean)).toBe(true)
      expect(fromOneAddress[20]).toBe(false)
      keys.push(
        fingerprint(secret, `mfa:${run}-a`),
        fingerprint(secret, `mfa-ip:${run}-ip1`),
        fingerprint(secret, `mfa-ip:${run}-ip2`),
        ...Array.from({ length: 21 }, (_, i) => fingerprint(secret, `mfa:${run}-u${i}`)),
      )
    } finally {
      await db.asAdmin("delete from public.sign_in_requests where key_hash = any($1)", [keys])
      await db.end()
    }
  })
})
