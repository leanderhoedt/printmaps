"use server"

import { redirect } from "next/navigation"

import { auditAccount } from "@/lib/auth/audit"
import { authClient } from "@/lib/auth/server"
import { isSetupCode, setupCodeValid } from "@/lib/auth/setup-code"
import { readStaffSession } from "@/lib/auth/staff"
import { serviceDb } from "@/lib/db/service-client"
import { messages } from "@/lib/messages"

// Ticket 16 (FR-053.3–6, D-043). Each action reads the staff decision itself from the verified session; the page and
// Proxy checks are not trusted here. A Server Action has no HTTP status, so a refusal is a "failed" state (as D-040's
// rate limit). Supabase Auth enforces the factor rules too: adding or removing a factor needs AAL2
// (tests/integration/staff-mfa.test.ts). A factor counts only once registered with the operator's set-up code.

export type CodeError = "format" | "invalid" | "setup" | "failed"
export type EnrolState =
  | { status: "start"; error?: CodeError }
  | {
      status: "scan"
      factorId: string
      qr: string
      secret: string
      setupCode: string
      error?: CodeError
    }
export type CodeState = { error?: CodeError }

const CODE = /^\d{6}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim()
const totpCode = (form: FormData) => field(form, "code").replace(/\s/g, "")

async function currentStaff() {
  const client = await authClient()
  return { client, ...(await readStaffSession(client)) }
}

/** Registers a verified factor with the set-up code, consuming the code (public.register_staff_factor). */
async function register(userId: string, setupCode: string, factorId: string) {
  const { data, error } = await serviceDb().rpc("register_staff_factor", {
    account: userId,
    setup_code: setupCode,
    factor: factorId,
  })
  if (error) console.error("Factor registration failed:", error.message)
  return data === true
}

/**
 * Adding an authenticator: the set-up code first (checked, not yet used), then the QR code, then the first code from the
 * app, which verifies the factor and registers it with the set-up code.
 */
export async function enrol(previous: EnrolState, form: FormData): Promise<EnrolState> {
  const { client, access, user, pendingFactor } = await currentStaff()
  // Only an editor or admin with no factor at all; a second factor would need AAL2 anyway.
  if (access.status !== "needs_mfa" || access.enrolled || pendingFactor || !user)
    return { status: "start", error: "failed" }

  if (previous.status === "start") {
    const setupCode = field(form, "setupCode")
    if (!isSetupCode(setupCode)) return { status: "start", error: "format" }
    if (!(await setupCodeValid(user.id, setupCode))) return { status: "start", error: "setup" }
    // An abandoned set-up leaves an unverified factor; it goes, so the new QR code is the only one.
    for (const factor of user.factors ?? [])
      if (factor.status === "unverified") await client.auth.mfa.unenroll({ factorId: factor.id })
    const { data, error } = await client.auth.mfa.enroll({
      factorType: "totp",
      issuer: messages.brand.name,
    })
    if (error) return { status: "start", error: "failed" }
    return {
      status: "scan",
      factorId: data.id,
      qr: data.totp.qr_code,
      secret: data.totp.secret,
      setupCode,
    }
  }

  const code = totpCode(form)
  if (!CODE.test(code)) return { ...previous, error: "format" }
  // The factor id and set-up code come back from the browser: Supabase Auth verifies only a factor of this user, and
  // the database checks the code again when it registers.
  if (!UUID.test(previous.factorId)) return { status: "start", error: "failed" }
  const verified = await client.auth.mfa.challengeAndVerify({ factorId: previous.factorId, code })
  if (verified.error) {
    await auditAccount("mfa.failed", user.id, { step: "enrol" })
    return { ...previous, error: "invalid" }
  }
  if (!(await register(user.id, previous.setupCode, previous.factorId))) {
    // The code expired or was used meanwhile: the factor goes again (the session is AAL2 now, so it may).
    await client.auth.mfa.unenroll({ factorId: previous.factorId })
    return { status: "start", error: "setup" }
  }
  redirect("/admin")
}

/**
 * A verified factor added straight through Supabase Auth, without a set-up code: it counts only once its owner proves
 * both, the set-up code and a code from that authenticator. Anyone else asks an admin to reset (docs/ROLES.md).
 */
export async function finishSetup(_previous: CodeState, form: FormData): Promise<CodeState> {
  const { client, access, user, pendingFactor } = await currentStaff()
  if (access.status !== "needs_mfa" || access.enrolled || !user || !pendingFactor)
    return { error: "failed" }
  const setupCode = field(form, "setupCode")
  const code = totpCode(form)
  if (!isSetupCode(setupCode) || !CODE.test(code)) return { error: "format" }
  if (!(await setupCodeValid(user.id, setupCode))) return { error: "setup" }
  const verified = await client.auth.mfa.challengeAndVerify({ factorId: pendingFactor.id, code })
  if (verified.error) {
    await auditAccount("mfa.failed", user.id, { step: "finish" })
    return { error: "invalid" }
  }
  if (!(await register(user.id, setupCode, pendingFactor.id))) return { error: "setup" }
  redirect("/admin")
}

/** The challenge at each admin sign-in: a code from the registered factor raises the session to AAL2. */
export async function verify(_previous: CodeState, form: FormData): Promise<CodeState> {
  const { client, access, user, factor } = await currentStaff()
  if (access.status !== "needs_mfa" || !access.enrolled || !user || !factor)
    return { error: "failed" }
  const code = totpCode(form)
  if (!CODE.test(code)) return { error: "format" }
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
  if (error) {
    await auditAccount("mfa.failed", user.id, { step: "challenge" })
    return { error: "invalid" }
  }
  await auditAccount("mfa.verified", user.id, { factor_id: factor.id })
  redirect("/admin")
}
