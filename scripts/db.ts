// The database toolbox (ticket 80, ADR-0008): `pnpm db:migrate`, `pnpm db:reset` (local only), `pnpm db:env`
// (local only) and `pnpm test:db`. Migrations are plain SQL files in db/migrations, applied in name order, each in its
// own transaction, recorded with a checksum so an applied file can never change silently.
import { execFileSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"

const MIGRATIONS = "db/migrations"
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/

/** Applies the pending migrations in `dir` to the database at `url`; returns the names it applied. */
export async function migrate(url: string, dir = MIGRATIONS): Promise<string[]> {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    await client.query(`create table if not exists public.schema_migrations (
      name text primary key, checksum text not null, applied_at timestamptz not null default now())`)
    const done = new Map<string, string>(
      (await client.query("select name, checksum from public.schema_migrations")).rows.map(
        (r: { name: string; checksum: string }) => [r.name, r.checksum],
      ),
    )
    const applied: string[] = []
    for (const name of readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      const sql = readFileSync(join(dir, name), "utf8")
      const checksum = createHash("sha256").update(sql).digest("hex")
      const previous = done.get(name)
      if (previous) {
        if (previous !== checksum)
          throw new Error(`${name} was applied and has changed since: add a new migration instead`)
        continue
      }
      await client.query("begin")
      try {
        await client.query(sql)
        await client.query(
          "insert into public.schema_migrations (name, checksum) values ($1, $2)",
          [name, checksum],
        )
        await client.query("commit")
      } catch (error) {
        await client.query("rollback")
        throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`)
      }
      applied.push(name)
    }
    return applied
  } finally {
    await client.end()
  }
}

/** Refuses anything but the local Docker database: reset and env never touch a hosted one. */
function localOnly(url: string) {
  const { hostname } = new URL(url)
  if (!LOCAL.test(hostname)) throw new Error(`Refusing: ${hostname} is not the local database.`)
}

const withDatabase = (url: string, database: string) => {
  const u = new URL(url)
  u.pathname = `/${database}`
  return u.href
}

async function run(url: string, sql: string, values: unknown[] = []) {
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    return await client.query(sql, values)
  } finally {
    await client.end()
  }
}

/** Local only: an empty database, every migration, then the demo seed. */
async function reset(url: string) {
  localOnly(url)
  const database = new URL(url).pathname.slice(1)
  await run(withDatabase(url, "postgres"), `drop database if exists "${database}" with (force)`)
  await run(withDatabase(url, "postgres"), `create database "${database}"`)
  const applied = await migrate(url)
  if (existsSync("db/seed.sql")) await run(url, readFileSync("db/seed.sql", "utf8"))
  return applied
}

/** The login roles the app and operator use (ADR-0008); their passwords are set here locally, never in a migration. */
const LOGIN_ROLES = {
  DATABASE_URL_APP: "atlas_app",
  DATABASE_URL_PUBLIC: "atlas_public",
  DATABASE_URL_OPERATOR: "atlas_operator",
} as const

/** Local only: gives the login roles fresh passwords and writes their URLs and local secrets into .env.local. */
async function env(url: string) {
  localOnly(url)
  const values: Record<string, string> = {
    DATABASE_URL_ADMIN: url,
    LOCAL_INBOX_URL: "http://127.0.0.1:55025",
    BETTER_AUTH_SECRET: randomBytes(32).toString("base64url"),
    MFA_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  }
  for (const [name, role] of Object.entries(LOGIN_ROLES)) {
    const password = randomBytes(18).toString("base64url")
    const exists = (await run(url, "select 1 from pg_roles where rolname = $1", [role])).rowCount
    if (exists) await run(url, `alter role ${role} password '${password}'`)
    const u = new URL(url)
    u.username = role
    u.password = password
    values[name] = u.href
  }
  // Keep every other line (the app's other settings) and replace only these.
  const lines = existsSync(".env.local") ? readFileSync(".env.local", "utf8").split("\n") : []
  const kept = lines.filter((line) => !Object.keys(values).some((k) => line.startsWith(`${k}=`)))
  writeFileSync(
    ".env.local",
    [
      ...kept.filter((line, i) => line || i < kept.length - 1),
      "# Local Postgres stack (ticket 80, `pnpm db:env`); never commit, never in an app environment elsewhere.",
      ...Object.entries(values).map(([k, v]) => `${k}=${v}`),
      "",
    ].join("\n"),
  )
}

/** pgTAP: every file in db/tests, run by pg_prove inside the database container. */
function testDb() {
  execFileSync(
    "docker",
    ["compose", "exec", "-T", "db", "sh", "-c", "pg_prove -U postgres -d atlas /tests/*.sql"],
    { stdio: "inherit" },
  )
}

// Run as a script, not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const url = process.env.DATABASE_URL_ADMIN ?? "postgres://postgres:postgres@127.0.0.1:55432/atlas"
  const command = process.argv[2]
  try {
    if (command === "migrate") {
      const applied = await migrate(url)
      console.log(applied.length ? `Applied ${applied.join(", ")}.` : "No pending migrations.")
    } else if (command === "reset") {
      const applied = await reset(url)
      console.log(`Reset the local database: ${applied.length} migrations and the seed.`)
    } else if (command === "env") {
      await env(url)
      console.log("Wrote the local database settings into .env.local.")
    } else if (command === "test") testDb()
    else {
      console.error("Usage: node scripts/db.ts migrate|reset|env|test")
      process.exitCode = 1
    }
  } catch (error) {
    // Only the message: a driver error can hold the connection string.
    console.error(
      error instanceof Error ? error.message.replaceAll(url, "<DATABASE_URL_ADMIN>") : "Failed.",
    )
    process.exitCode = 1
  }
}
