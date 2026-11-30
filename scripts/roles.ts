// `pnpm roles grant|revoke <email> <editor|admin>`, `pnpm roles list`, `pnpm roles setup-code <email>` and
// `pnpm roles reset-mfa <email>` (tickets 10 and 16, FR-053.1–4, D-043, docs/ROLES.md): the only way to change a role,
// the one-time set-up codes that register a second factor, and the lost-factor recovery. `pnpm roles forget-actor
// <name>` (ticket 61, FR-051) replaces a departed operator's name with a pseudonym in every record that keeps it. It connects as atlas_operator
// (DATABASE_URL_OPERATOR, ADR-0008), a connection the app never has; neither app role (atlas_public, atlas_app) can
// write role_assignments. Every change writes an audit event (trigger), with the operator's name as actor.
import { randomInt } from "node:crypto"
import { realpathSync } from "node:fs"
import { userInfo } from "node:os"
import { fileURLToPath } from "node:url"
import postgres from "postgres"

import { redact } from "./redact.ts"

export const ROLES = ["editor", "admin"] as const
export type Role = (typeof ROLES)[number]
type Sql = postgres.Sql

/** Grants or revokes a role for the account with this email, in one transaction with its audit event. */
export async function changeRole(
  sql: Sql,
  action: "grant" | "revoke",
  email: string,
  role: Role,
  actor: string,
) {
  if (!ROLES.includes(role)) throw new Error(`Unknown role "${role}": use ${ROLES.join(" or ")}.`)
  if (!actor.trim()) throw new Error("The operator name is empty.")
  return sql.begin(async (tx) => {
    await tx`select set_config('app.actor', ${actor}, true)`
    const [user] = await tx<
      { id: string }[]
    >`select id from auth."user" where lower(email) = lower(${email.trim()})`
    if (!user)
      throw new Error(`No account uses ${email}. The person signs in once at /login first.`)
    const changed =
      action === "grant"
        ? await tx`insert into public.role_assignments (user_id, role, granted_by)
                   values (${user.id}, ${role}, ${actor}) on conflict do nothing returning role`
        : await tx`delete from public.role_assignments where user_id = ${user.id} and role = ${role} returning role`
    return changed.length > 0
  })
}

/** Every role assignment, with the account's email and whether it has a registered second factor. */
export const listRoles = (sql: Sql) =>
  sql<{ email: string; role: Role; granted_at: Date; granted_by: string; mfa: boolean }[]>`
    select u.email, r.role, r.granted_at, r.granted_by,
           exists (select 1 from public.staff_factors s
                   where s.user_id = u.id and s.registered_at is not null) as mfa
    from public.role_assignments r join auth."user" u on u.id = r.user_id
    order by u.email, r.role`

const SETUP_CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ" // Crockford base32: no I, L, O or U to misread
const SETUP_CODE_HOURS = 24

/**
 * A one-time set-up code (D-043): the person enters it when adding their authenticator at /admin/mfa, and only a factor
 * registered with it opens /admin. 60 random bits, stored as a hash, valid 24 hours, replacing any earlier code. Give it
 * to the person outside email (in person, by phone or video), never through the mailbox it protects.
 */
export async function issueSetupCode(sql: Sql, email: string, actor: string) {
  if (!actor.trim()) throw new Error("The operator name is empty.")
  const code = Array.from({ length: 3 }, () =>
    Array.from({ length: 4 }, () => SETUP_CODE_ALPHABET[randomInt(32)]).join(""),
  ).join("-")
  await sql.begin(async (tx) => {
    const [user] = await tx<
      { id: string }[]
    >`select id from auth."user" where lower(email) = lower(${email.trim()})`
    if (!user) throw new Error(`No account uses ${email}.`)
    await tx`insert into public.staff_enrolment_codes (user_id, code_hash, expires_at, created_by)
             values (${user.id}, public.setup_code_hash(${code}),
                     now() + make_interval(hours => ${SETUP_CODE_HOURS}), ${actor})
             on conflict (user_id) do update
             set code_hash = excluded.code_hash, expires_at = excluded.expires_at,
                 created_by = excluded.created_by, created_at = now()`
    // Who issued a code, and when, stays on record after a later code replaces it.
    await tx`insert into public.audit_events (actor, action, subject_user, details)
             values (${actor}, 'mfa.setup_code_issued', ${user.id},
                     ${tx.json({ valid_hours: SETUP_CODE_HOURS })})`
  })
  return code
}

/**
 * Lost-factor recovery (FR-053.4): removes every second factor of the account and ends all its sessions, in one
 * transaction with an `mfa.reset` audit event, then issues a new set-up code. Only after the operator has confirmed who
 * is asking, never by email alone (docs/ROLES.md). Returns how many factors were removed, and the code.
 */
export async function resetMfa(sql: Sql, email: string, actor: string) {
  if (!actor.trim()) throw new Error("The operator name is empty.")
  const removed = await sql.begin(async (tx) => {
    const [user] = await tx<
      { id: string }[]
    >`select id from auth."user" where lower(email) = lower(${email.trim()})`
    if (!user) throw new Error(`No account uses ${email}.`)
    await tx`select set_config('app.actor', ${actor}, true)` // names the operator on the mfa.removed events
    const factors =
      await tx`delete from public.staff_factors where user_id = ${user.id} returning registered_at`
    await tx`delete from auth.session where "userId" = ${user.id}` // their step-ups go with them
    await tx`insert into public.audit_events (actor, action, subject_user, details)
             values (${actor}, 'mfa.reset', ${user.id}, ${tx.json({ factors: factors.length })})`
    return factors.filter((f) => f.registered_at !== null).length
  })
  return { factors: removed, code: await issueSetupCode(sql, email, actor) }
}

/** A departed operator's name out of the audit trail and the issuer columns (migration 0023); returns the rows changed. */
export async function forgetActor(sql: Sql, name: string) {
  const [row] = await sql<
    { changed: string }[]
  >`select public.forget_actor(${name.trim()}) as changed`
  return Number(row!.changed)
}

const handOver = (email: string, code: string) =>
  `Set-up code for ${email}: ${code} (valid ${SETUP_CODE_HOURS} hours, works once). Give it to the person in person, ` +
  `by phone or by video, never by email. They sign in, open /admin/mfa and enter it when adding their authenticator.`

// Run as a script, not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const [action, email, role] = process.argv.slice(2)
  const url = process.env.DATABASE_URL_OPERATOR
  if (!url) {
    console.error(
      "Set DATABASE_URL_OPERATOR to the operator's connection (atlas_operator, docs/ROLES.md).",
    )
    process.exit(1)
  }
  let sql: Sql | undefined
  try {
    sql = postgres(url, { max: 1, onnotice: () => {} })
    if (action === "list") {
      for (const r of await listRoles(sql))
        console.log(
          `${r.email}\t${r.role}\tgranted ${r.granted_at.toISOString()} by ${r.granted_by}\t${r.mfa ? "two-step on" : "no second factor yet"}`,
        )
    } else if ((action === "reset-mfa" || action === "setup-code") && email) {
      const actor = process.env.ROLES_ACTOR || userInfo().username
      if (action === "reset-mfa") {
        const { factors, code } = await resetMfa(sql, email, actor)
        console.log(`Removed ${factors} second factor(s) of ${email} and ended its sessions.`)
        console.log(handOver(email, code))
      } else console.log(handOver(email, await issueSetupCode(sql, email, actor)))
    } else if ((action === "grant" || action === "revoke") && email && role) {
      const actor = process.env.ROLES_ACTOR || userInfo().username
      const changed = await changeRole(sql, action, email, role as Role, actor)
      const verb = action === "grant" ? `Granted ${role} to` : `Revoked ${role} from`
      console.log(
        changed
          ? `${verb} ${email}.`
          : `No change: ${email} ${action === "grant" ? "already has" : "does not have"} ${role}.`,
      )
      // A new editor or admin needs a set-up code for their authenticator, unless one is registered already.
      if (
        action === "grant" &&
        !(await listRoles(sql)).some((r) => r.email === email.toLowerCase() && r.mfa)
      )
        console.log(handOver(email, await issueSetupCode(sql, email, actor)))
    } else if (action === "forget-actor" && email) {
      // The second argument is the operator's name here, as `pnpm roles list` shows it ("by …").
      console.log(
        `Replaced "${email}" with a pseudonym in ${await forgetActor(sql, email)} record(s).`,
      )
    } else {
      console.error(
        "Usage: pnpm roles grant|revoke <email> <editor|admin>, pnpm roles setup-code|reset-mfa <email>, pnpm roles forget-actor <operator name>, or pnpm roles list",
      )
      process.exitCode = 1
    }
  } catch (error) {
    // Only the message: a driver error object can hold the connection string, password included.
    console.error(
      error instanceof Error ? redact(error.message, url, "DATABASE_URL_OPERATOR") : "Failed.",
    )
    process.exitCode = 1
  } finally {
    await sql?.end()
  }
}
