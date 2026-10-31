import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import postgres from "postgres"
import { afterAll, describe, expect, it } from "vitest"

import { readStaffSession } from "../../lib/auth/staff"
import { issueSetupCode, listRoles, resetMfa } from "../../scripts/roles"
import type { Database } from "../../lib/db/supabase-types"
import { FIXTURE_TOTP_SECRET, totp } from "../support/totp"

// Ticket 16 (FR-053.3–7, TEST-SEAMS S4, scenario 16) against the local Supabase Auth: real AAL1 and AAL2 sessions for
// the fixture accounts (supabase/seed.sql). U-ADMIN has a verified factor with the fixture secret; U-EDITOR has none.
const API_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const service = createClient<Database>(API_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, options)
const sql = postgres(process.env.ROLES_DATABASE_URL!, { max: 1, onnotice: () => {} })
const EDITOR = "c0000000-0000-4000-8000-000000000002"
const STRANGER = "c0000000-0000-4000-8000-000000000005"

/** A real session, the way people sign in (one-time link, D-037). */
async function signIn(email: string) {
  const link = await service.auth.admin.generateLink({ type: "magiclink", email })
  if (link.error) throw link.error
  const session = createClient<Database>(
    API_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    options,
  )
  const { error } = await session.auth.verifyOtp({
    token_hash: link.data.properties.hashed_token,
    type: "magiclink",
  })
  if (error) throw error
  return session
}

/** Enrols and verifies a TOTP factor straight with Supabase Auth (as anyone holding the mailbox could). */
async function enrolTotp(session: SupabaseClient<Database>) {
  const enrolled = await session.auth.mfa.enroll({ factorType: "totp" })
  if (enrolled.error) throw enrolled.error
  const verified = await session.auth.mfa.challengeAndVerify({
    factorId: enrolled.data.id,
    code: totp(enrolled.data.totp.secret),
  })
  if (verified.error) throw verified.error
  return enrolled.data.id
}

/** What the server does after the first code (app/admin/mfa/actions.ts): register the factor with the set-up code. */
const register = async (account: string, code: string, factor: string) =>
  (await service.rpc("register_staff_factor", { account, setup_code: code, factor })).data

afterAll(async () => {
  // The fixture admin factor stays; factors made here go.
  await sql`delete from auth.mfa_factors where user_id in (${EDITOR}, ${STRANGER})`
  await sql`delete from public.staff_enrolment_codes where user_id in (${EDITOR}, ${STRANGER})`
  await sql.end()
})

describe("staff sessions and MFA (S4)", () => {
  it("an editor's factor opens admin only once registered with the operator's set-up code", async () => {
    const code = await issueSetupCode(sql, "u-editor@fixtures.example.test", "test")
    const editor = await signIn("u-editor@fixtures.example.test")
    expect((await readStaffSession(editor)).access).toEqual({
      status: "needs_mfa",
      enrolled: false,
    })
    // Enrolled and verified with Supabase Auth, the session is AAL2, yet without registration it is refused.
    const factor = await enrolTotp(editor)
    const pending = await readStaffSession(editor)
    expect(pending.access).toEqual({ status: "needs_mfa", enrolled: false })
    expect(pending.pendingFactor?.id).toBe(factor)
    expect(await register(EDITOR, "WRONG-WRONG-0000", factor)).toBe(false)
    expect(await register(EDITOR, code, factor)).toBe(true)
    const { access, factor: registered } = await readStaffSession(editor)
    expect(access).toMatchObject({ status: "allowed", roles: ["editor"] })
    expect(registered?.id).toBe(factor)
    // Removing the factor through Supabase Auth (possible at AAL2) removes the registration, audited.
    expect((await editor.auth.mfa.unenroll({ factorId: factor })).error).toBeNull()
    expect((await readStaffSession(editor)).access.status).toBe("needs_mfa")
    const [removed] = await sql`select action from public.audit_events
                                where subject_user = ${EDITOR} order by id desc limit 1`
    expect(removed?.action).toBe("mfa.removed")
  })

  it("the fixture admin signs in at AAL1, is refused, and is allowed after the TOTP challenge", async () => {
    const admin = await signIn("u-admin@fixtures.example.test")
    expect((await readStaffSession(admin)).access).toEqual({ status: "needs_mfa", enrolled: true })
    const { data } = await admin.auth.mfa.listFactors()
    const factorId = data!.totp[0]!.id
    const wrong = await admin.auth.mfa.challengeAndVerify({ factorId, code: "000000" })
    expect(wrong.error).not.toBeNull()
    expect((await readStaffSession(admin)).access.status).toBe("needs_mfa")
    const right = await admin.auth.mfa.challengeAndVerify({
      factorId,
      code: totp(FIXTURE_TOTP_SECRET),
    })
    expect(right.error).toBeNull()
    const { access } = await readStaffSession(admin)
    expect(access).toMatchObject({ status: "allowed", roles: ["admin"] })
    // The admin session ends 12 hours after this sign-in (FR-053.5).
    const now = Date.now() / 1000
    expect(access.status === "allowed" && access.expiresAt - now).toBeGreaterThan(12 * 3600 - 60)
    expect(access.status === "allowed" && access.expiresAt - now).toBeLessThanOrEqual(12 * 3600)
    expect((await readStaffSession(admin, now + 12 * 3600 + 60)).access).toEqual({
      status: "expired",
    })
  })

  it("a stolen mailbox (an AAL1 session) cannot add or remove a factor of an enrolled account", async () => {
    const thief = await signIn("u-admin@fixtures.example.test")
    const added = await thief.auth.mfa.enroll({ factorType: "totp", friendlyName: "Thief" })
    // The one-factor cap answers first (max_enrolled_factors = 1); without it, the AAL2 rule refuses.
    expect(added.error?.code, "enrol a second factor at AAL1").toBe("too_many_enrolled_mfa_factors")
    const removed = await thief.auth.mfa.unenroll({
      factorId: "f0000000-0000-4000-8000-000000000001",
    })
    expect(removed.error?.code, "remove the factor at AAL1").toBe("insufficient_aal")
    const [factor] = await sql`select status from auth.mfa_factors
                               where id = 'f0000000-0000-4000-8000-000000000001'`
    expect(factor?.status).toBe("verified")
  })

  it("a second factor confers nothing without a role, and no session can grant itself one", async () => {
    const stranger = await signIn("u-stranger@fixtures.example.test")
    await enrolTotp(stranger)
    expect((await readStaffSession(stranger)).access).toEqual({ status: "no_role" })
    const granted = await stranger
      .from("role_assignments")
      .insert({ user_id: STRANGER, role: "admin", granted_by: "self" })
    expect(granted.error).not.toBeNull()
    const metadata = await stranger.auth.updateUser({ data: { role: "admin" } })
    expect(metadata.error).toBeNull()
    expect((await readStaffSession(stranger)).access).toEqual({ status: "no_role" })
  })

  it("a signed-out client is signed out", async () => {
    const anon = createClient<Database>(
      API_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      options,
    )
    expect((await readStaffSession(anon)).access).toEqual({ status: "signed_out" })
  })

  it("lost factor: `pnpm roles reset-mfa` removes the factors, ends the sessions and writes an audit event", async () => {
    await sql`delete from auth.mfa_factors where user_id = ${EDITOR}` // independent of the tests above
    const editor = await signIn("u-editor@fixtures.example.test")
    const factor = await enrolTotp(editor)
    expect(
      await register(
        EDITOR,
        await issueSetupCode(sql, "u-editor@fixtures.example.test", "test"),
        factor,
      ),
    ).toBe(true)
    expect((await readStaffSession(editor)).access.status).toBe("allowed")
    expect(
      (await listRoles(sql)).find((r) => r.email === "u-editor@fixtures.example.test"),
    ).toMatchObject({
      role: "editor",
      mfa: true,
    })
    const reset = await resetMfa(sql, "U-Editor@fixtures.example.test", "operator")
    expect(reset.factors).toBe(1)
    expect(reset.code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/) // a new set-up code for the new authenticator
    // The old session is gone at once: the Auth server no longer accepts its token.
    expect((await readStaffSession(editor)).access).toEqual({ status: "signed_out" })
    expect(
      (await listRoles(sql)).find((r) => r.email === "u-editor@fixtures.example.test")?.mfa,
    ).toBe(false)
    const [event] = await sql`select actor, details from public.audit_events
                              where action = 'mfa.reset' and subject_user = ${EDITOR} order by id desc limit 1`
    expect(event).toMatchObject({ actor: "operator", details: { factors: 1 } })
    // A new sign-in must enrol again.
    const again = await signIn("u-editor@fixtures.example.test")
    expect((await readStaffSession(again)).access).toEqual({ status: "needs_mfa", enrolled: false })
    await expect(resetMfa(sql, "nobody@fixtures.example.test", "operator")).rejects.toThrow(
      /No account/,
    )
  })

  it("one factor per account, and a second, unregistered factor beside the registered one blocks admin", async () => {
    const admin = await signIn("u-admin@fixtures.example.test")
    const { data } = await admin.auth.mfa.listFactors()
    await admin.auth.mfa.challengeAndVerify({
      factorId: data!.totp[0]!.id,
      code: totp(FIXTURE_TOTP_SECRET),
    })
    expect((await readStaffSession(admin)).access.status).toBe("allowed")
    // Supabase Auth allows one factor (max_enrolled_factors = 1), even at AAL2.
    expect(
      (await admin.auth.mfa.enroll({ factorType: "totp", friendlyName: "Second" })).error,
    ).not.toBeNull()
    // Should one appear anyway (inserted here), it blocks access until registered or reset.
    await sql`insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
              values ('f0000000-0000-4000-8000-0000000000a2', 'c0000000-0000-4000-8000-000000000001', 'Second',
                      'totp', 'verified', now(), now(), 'JBSWY3DPEHPK3PXP')`
    try {
      const blocked = await signIn("u-admin@fixtures.example.test")
      await blocked.auth.mfa.challengeAndVerify({
        factorId: data!.totp[0]!.id,
        code: totp(FIXTURE_TOTP_SECRET),
      })
      expect((await readStaffSession(blocked)).access).toEqual({
        status: "needs_mfa",
        enrolled: false,
      })
    } finally {
      await sql`delete from auth.mfa_factors where id = 'f0000000-0000-4000-8000-0000000000a2'`
    }
  })
})
