"use server"

import { createHmac } from "node:crypto"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { renderSVG } from "uqr"

import { auditAccount } from "@/lib/auth/audit"
import { open, seal } from "@/lib/auth/secret-box"
import { appAuth } from "@/lib/auth/server"
import { isSetupCode, setupCodeValid } from "@/lib/auth/setup-code"
import { readStaffSession } from "@/lib/auth/staff"
import { generateSecret, otpauthUri, verifyTotp } from "@/lib/auth/totp"
import { appDb } from "@/lib/db/pool"
import { messages } from "@/lib/messages"

// Tickets 16 and 84 (FR-053.3–6, D-043, ADR-0008). Each action reads the staff decision itself from the verified
// session; the page and Proxy checks are not trusted here. A Server Action has no HTTP status, so a refusal is a
// "failed" state (as D-040's rate limit). The factor is ours: its secret is sealed with MFA_ENCRYPTION_KEY, a code works
// once (last_used_step), five attempts an hour per account and twenty per address, and a factor counts only once
// registered with the operator's set-up code. A step-up marks only this Better Auth session.

export type CodeError = "format" | "invalid" | "setup" | "limited" | "failed"
export type EnrolState =
  | { status: "start"; error?: CodeError }
  | { status: "scan"; qr: string; secret: string; setupCode: string; error?: CodeError }
export type CodeState = { error?: CodeError }

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim()
const totpCode = (form: FormData) => field(form, "code").replace(/\s/g, "")

async function currentStaff() {
  const h = await headers()
  const db = appDb()
  return { db, headers: h, ...(await readStaffSession(appAuth(), db, h)) }
}

function sealKey() {
  const key = process.env.MFA_ENCRYPTION_KEY
  if (!key) throw new Error("Set MFA_ENCRYPTION_KEY.")
  return key
}

/** Five code attempts an hour per account and twenty per client address (the sign-in limiter, its own keys). */
async function takeAttempt(userId: string, h: Headers) {
  const secret = process.env.ABUSE_HMAC_SECRET
  if (!secret) return false
  const key = (v: string) => createHmac("sha256", secret).update(v).digest("hex")
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
  const { rows } = await appDb().query<{ wait: number }>(
    "select public.take_sign_in_slot($1, $2) as wait",
    [key(`mfa:${userId}`), key(`mfa-ip:${ip}`)],
  )
  return rows[0]?.wait === 0
}

/** Checks a code against a factor and records its step, atomically: two requests cannot both use one code. */
async function spendCode(factorId: string, secret: string, code: string, lastStep: number | null) {
  const step = verifyTotp(secret, code, Date.now(), lastStep)
  if (step === null) return false
  const { rowCount } = await appDb().query(
    `update public.staff_factors set last_used_step = $2
     where id = $1 and (last_used_step is null or last_used_step < $2)`,
    [factorId, step],
  )
  return rowCount === 1
}

async function stepUp(sessionId: string, userId: string, factorId: string) {
  await appDb().query(
    `insert into public.staff_step_ups (session_id, user_id, factor_id) values ($1, $2, $3)
     on conflict (session_id) do update set verified_at = now(), factor_id = excluded.factor_id`,
    [sessionId, userId, factorId],
  )
}

const qrOf = (uri: string) => `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(uri))}`

/**
 * Adding an authenticator: the set-up code first (checked, not yet used), then the QR code, then the first code from the
 * app, which proves the factor and registers it with the set-up code in one database transaction.
 */
export async function enrol(previous: EnrolState, form: FormData): Promise<EnrolState> {
  const { db, headers: h, access, user, sessionId, factor } = await currentStaff()
  // Only an editor or admin without a registered factor enrols; a lost authenticator is the operator's reset.
  if (access.status !== "needs_mfa" || access.enrolled || !user || !sessionId)
    return { status: "start", error: "failed" }

  if (previous.status === "start") {
    const setupCode = field(form, "setupCode")
    if (!isSetupCode(setupCode)) return { status: "start", error: "format" }
    if (!(await setupCodeValid(db, user.id, setupCode))) return { status: "start", error: "setup" }
    // A new set-up replaces an unfinished one, so the QR code shown is the only one that works.
    const secret = generateSecret()
    await db.query(
      "delete from public.staff_factors where user_id = $1 and registered_at is null",
      [user.id],
    )
    await db.query(
      "insert into public.staff_factors (user_id, secret_ciphertext) values ($1, $2)",
      [user.id, seal(secret, sealKey())],
    )
    const uri = otpauthUri(secret, user.email, messages.brand.name)
    return { status: "scan", qr: qrOf(uri), secret, setupCode }
  }

  const code = totpCode(form)
  if (!/^\d{6}$/.test(code)) return { ...previous, error: "format" }
  if (!factor || factor.registeredAt) return { status: "start", error: "failed" }
  if (!(await takeAttempt(user.id, h))) return { ...previous, error: "limited" }
  const secret = open(factor.secretCiphertext, sealKey())
  if (!(await spendCode(factor.id, secret, code, factor.lastUsedStep))) {
    await auditAccount("mfa.failed", user.id, { step: "enrol" })
    return { ...previous, error: "invalid" }
  }
  // The set-up code comes back from the browser; the database checks it again as it registers (one transaction).
  const { rows } = await db.query<{ ok: boolean }>(
    "select public.register_staff_factor($1, $2, $3) as ok",
    [user.id, previous.setupCode, factor.id],
  )
  if (rows[0]?.ok !== true) return { status: "start", error: "setup" }
  await stepUp(sessionId, user.id, factor.id)
  redirect("/admin")
}

/** The challenge at each admin sign-in: a code from the registered factor steps up this session. */
export async function verify(_previous: CodeState, form: FormData): Promise<CodeState> {
  const { headers: h, access, user, sessionId, factor } = await currentStaff()
  if (
    access.status !== "needs_mfa" ||
    !access.enrolled ||
    !user ||
    !sessionId ||
    !factor?.registeredAt
  )
    return { error: "failed" }
  const code = totpCode(form)
  if (!/^\d{6}$/.test(code)) return { error: "format" }
  if (!(await takeAttempt(user.id, h))) return { error: "limited" }
  const secret = open(factor.secretCiphertext, sealKey())
  if (!(await spendCode(factor.id, secret, code, factor.lastUsedStep))) {
    await auditAccount("mfa.failed", user.id, { step: "challenge" })
    return { error: "invalid" }
  }
  await stepUp(sessionId, user.id, factor.id)
  await auditAccount("mfa.verified", user.id, { factor_id: factor.id })
  redirect("/admin")
}
