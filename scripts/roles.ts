// `pnpm roles grant|revoke <email> <editor|admin>` and `pnpm roles list` (ticket 10, FR-053.1–2, docs/ROLES.md): the only
// way to change a role. It uses ROLES_DATABASE_URL, a privileged Postgres connection that the app never has; no API
// role (anon, authenticated, service_role) can write role_assignments. Every change writes an audit event (trigger),
// with the operator's name as actor.
import { realpathSync } from "node:fs"
import { userInfo } from "node:os"
import { fileURLToPath } from "node:url"
import postgres from "postgres"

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
    >`select id from auth.users where lower(email) = lower(${email.trim()})`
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

/** Every role assignment, with the account's email. */
export const listRoles = (sql: Sql) =>
  sql<{ email: string; role: Role; granted_at: Date; granted_by: string }[]>`
    select u.email, r.role, r.granted_at, r.granted_by
    from public.role_assignments r join auth.users u on u.id = r.user_id
    order by u.email, r.role`

// Run as a script, not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const [action, email, role] = process.argv.slice(2)
  const url = process.env.ROLES_DATABASE_URL
  if (!url) {
    console.error("Set ROLES_DATABASE_URL to a privileged Postgres connection (docs/ROLES.md).")
    process.exit(1)
  }
  let sql: Sql | undefined
  try {
    sql = postgres(url, { max: 1, onnotice: () => {} })
    if (action === "list") {
      for (const r of await listRoles(sql))
        console.log(
          `${r.email}\t${r.role}\tgranted ${r.granted_at.toISOString()} by ${r.granted_by}`,
        )
    } else if ((action === "grant" || action === "revoke") && email && role) {
      const actor = process.env.ROLES_ACTOR || userInfo().username
      const changed = await changeRole(sql, action, email, role as Role, actor)
      const verb = action === "grant" ? `Granted ${role} to` : `Revoked ${role} from`
      console.log(
        changed
          ? `${verb} ${email}.`
          : `No change: ${email} ${action === "grant" ? "already has" : "does not have"} ${role}.`,
      )
    } else {
      console.error("Usage: pnpm roles grant|revoke <email> <editor|admin>, or pnpm roles list")
      process.exitCode = 1
    }
  } catch (error) {
    // Only the message: a driver error object can hold the connection string, password included.
    console.error(
      error instanceof Error ? error.message.replace(url, "<ROLES_DATABASE_URL>") : "Failed.",
    )
    process.exitCode = 1
  } finally {
    await sql?.end()
  }
}
