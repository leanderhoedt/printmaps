// The database toolbox (tickets 80 and 88, ADR-0008): `pnpm db:migrate`, `pnpm db:reset` (local only), `pnpm db:env`
// (local only), `pnpm test:db`, and for a hosted development branch `db:passwords` and `db:seed`
// (docs/review/NEON-CUTOVER.md). Migrations are plain SQL files in db/migrations, applied in name order, each in its
// own transaction, recorded with a checksum so an applied file can never change silently.
import { execFileSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"

import { seal } from "../lib/auth/secret-box.ts"
import { isLocal, targetHost } from "../lib/demo-mode.ts"
import { redact } from "./redact.ts"

const MIGRATIONS = "db/migrations"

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
  if (!isLocal(url))
    throw new Error(`Refusing: ${targetHost(url) ?? "that URL"} is not the local database.`)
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

/** Local only: an empty database, every migration, the demo seed, the login roles' passwords and the MFA fixture. */
async function reset(url: string) {
  localOnly(url)
  const database = new URL(url).pathname.slice(1)
  await run(withDatabase(url, "postgres"), `drop database if exists "${database}" with (force)`)
  await run(withDatabase(url, "postgres"), `create database "${database}"`)
  const applied = await migrate(url)
  await authorizeTest(url)
  if (existsSync("db/seed.sql")) await run(url, readFileSync("db/seed.sql", "utf8"))
  await applyPasswords(url, process.env)
  await seedStaffFactor(url, process.env.MFA_ENCRYPTION_KEY)
  return applied
}

/**
 * Geo-expansion ticket 01 (ADR-0012 §2): every country of a database that gets the labelled fixtures is `test`, so they
 * publish and no genuine listing does. Only the local database (reset) or the development host named with
 * `--fixtures-on` (seed) get here; audited by the database's trigger like `pnpm countries`.
 */
async function authorizeTest(url: string) {
  await run(
    url,
    `begin;
     select set_config('app.actor', 'scripts/db.ts (fixtures)', true);
     update public.countries set publication = 'test' where publication <> 'test';
     commit;`,
  )
}

/**
 * The labelled fixtures on a hosted development branch (ticket 88). Never implied: the caller names the target's host
 * (`--fixtures-on <host>`), so a production URL in the environment cannot receive fixtures by accident.
 */
/** The host fixtures may go to: the URL's single host, and only when the caller named it with `flag`. */
export function seedTarget(url: string, confirmedHost: string | undefined, flag = "--fixtures-on") {
  const host = targetHost(url)
  if (!host)
    throw new Error("Refusing: the URL has no single host (a host parameter would redirect it).")
  if (confirmedHost !== host)
    throw new Error(`Refusing: pass ${flag} ${host} to seed into that database.`)
  return host
}

/**
 * The synthetic staging test data (STAGING-CONFIG §7, D-082): labelled test places and terms, no accounts, into the host
 * the caller names (`--staging-test-on <host>`) and no other. `pnpm data:guard` reports it everywhere else.
 */
async function seedStagingTest(url: string, confirmedHost: string | undefined) {
  seedTarget(url, confirmedHost, "--staging-test-on")
  await run(url, readFileSync("db/staging-test.sql", "utf8"))
}

async function seed(url: string, confirmedHost: string | undefined) {
  seedTarget(url, confirmedHost)
  await authorizeTest(url)
  await run(url, readFileSync("db/seed.sql", "utf8"))
  await seedStaffFactor(url, process.env.MFA_ENCRYPTION_KEY)
}

/** The login roles the app and operator use (ADR-0008); their passwords are set here locally, never in a migration. */
const LOGIN_ROLES = {
  DATABASE_URL_APP: "atlas_app",
  DATABASE_URL_AUTH: "atlas_auth",
  DATABASE_URL_PUBLIC: "atlas_public",
  DATABASE_URL_OPERATOR: "atlas_operator",
} as const
/** The gazetteer loader (ticket 04, migration 0052): on a hosted database, only for a load the owner approved. */
const LOADER_ROLE = { DATABASE_URL_LOADER: "gazetteer_loader" } as const

/**
 * The roles `pnpm db:passwords` sets: the routine login roles, or with `--loader` the gazetteer loader alone, so a
 * routine rotation never gives the loader a password (ADR-0008, docs/ROLES.md). Locally (`db:env`, `db:reset`) both.
 */
export const passwordRoles = (which: "routine" | "loader" | "local"): Record<string, string> =>
  which === "routine"
    ? LOGIN_ROLES
    : which === "loader"
      ? LOADER_ROLE
      : { ...LOGIN_ROLES, ...LOADER_ROLE }

/** Gives each existing login role of `roles` the password its URL in `env` carries. */
async function applyPasswords(
  url: string,
  env: Record<string, string | undefined>,
  roles: Record<string, string> = passwordRoles("local"),
) {
  const set: string[] = []
  for (const [name, role] of Object.entries(roles)) {
    const password = env[name] ? new URL(env[name]!).password : ""
    const exists = (await run(url, "select 1 from pg_roles where rolname = $1", [role])).rowCount
    if (exists && /^[A-Za-z0-9_-]+$/.test(password)) {
      await run(url, `alter role ${role} password '${password}'`)
      set.push(role)
    }
  }
  return set
}

/**
 * U-ADMIN's registered TOTP factor with the public fixture secret (FR-053.7, tests/support/totp.ts), sealed with this
 * environment's key so the app can open it. Local fixtures only (the account is in db/seed.sql).
 */
async function seedStaffFactor(url: string, key: string | undefined) {
  if (!key) return
  await run(
    url,
    `insert into public.staff_factors (user_id, secret_ciphertext, registered_at)
     select id, $1, '2026-08-01' from auth."user" where email = 'u-admin@fixtures.example.test'
     on conflict (user_id) do nothing`,
    [seal("JBSWY3DPEHPK3PXP", key)], // gitleaks:allow (public test fixture)
  )
}

/**
 * Local only: writes the database URLs and local secrets into .env.local, keeping values already there (so a reset
 * keeps working sessions and sealed secrets), and gives existing login roles those passwords.
 */
async function env(url: string) {
  localOnly(url)
  const lines = existsSync(".env.local") ? readFileSync(".env.local", "utf8").split("\n") : []
  const current = Object.fromEntries(
    lines
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
  )
  const keep = (name: string, make: () => string) => current[name] || make()
  const values: Record<string, string> = {
    DATABASE_URL_ADMIN: url,
    LOCAL_INBOX_URL: "http://127.0.0.1:55025",
    // Ticket 66: mail goes out by SMTP, locally to the stack's Mailpit (port 1025 inside, 55125 here).
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "55125",
    BETTER_AUTH_SECRET: keep("BETTER_AUTH_SECRET", () => randomBytes(32).toString("base64url")),
    MFA_ENCRYPTION_KEY: keep("MFA_ENCRYPTION_KEY", () => randomBytes(32).toString("base64")),
    ABUSE_HMAC_SECRET: keep("ABUSE_HMAC_SECRET", () => randomBytes(32).toString("hex")),
    NEXT_PUBLIC_SITE_URL: keep("NEXT_PUBLIC_SITE_URL", () => "http://localhost:3000"),
    MAIL_FROM: keep("MAIL_FROM", () => "atlas@localhost"),
    DEMO_MODE: keep("DEMO_MODE", () => "true"),
    // Ticket 50: the local media store (lib/media/store.ts), gitignored.
    MEDIA_DIR: keep("MEDIA_DIR", () => ".data/media"),
  }
  for (const [name, role] of Object.entries(passwordRoles("local"))) {
    const u = new URL(current[name] || url)
    u.username = role
    if (!current[name]) u.password = randomBytes(18).toString("base64url")
    values[name] = u.href
  }
  await applyPasswords(url, values)
  // Keep every other line (the app's other settings) and replace only these.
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
    } else if (command === "passwords") {
      // The operator's step on a hosted branch: each login role gets the password its DATABASE_URL_* carries; with
      // --loader only the gazetteer loader, for a load the owner approved.
      const flags = process.argv.slice(3).filter((arg) => arg !== "--")
      if (flags.some((f) => f !== "--loader"))
        throw new Error("Usage: pnpm db:passwords [--loader]")
      const roles = passwordRoles(flags.includes("--loader") ? "loader" : "routine")
      const set = await applyPasswords(url, process.env, roles)
      const skipped = Object.values(roles).filter((role) => !set.includes(role))
      console.log(`Set the passwords of ${set.join(", ") || "no role"}.`)
      if (skipped.length) {
        // A missing role or URL, or a password with characters other than letters, digits, - and _.
        console.error(`Not set: ${skipped.join(", ")}.`)
        process.exitCode = 1
      }
    } else if (command === "seed") {
      // Exactly one flag and its host: anything else (a typo, a stray argument) is refused before any write, so it
      // never falls through to the fixtures. pnpm may pass a `--` through.
      const [flag, host, ...rest] = process.argv.slice(3).filter((arg) => arg !== "--")
      if (rest.length || (flag !== "--fixtures-on" && flag !== "--staging-test-on"))
        throw new Error(
          "Usage: pnpm db:seed --fixtures-on <host> (development branches) or --staging-test-on <host> (staging).",
        )
      if (flag === "--staging-test-on") {
        await seedStagingTest(url, host)
        console.log(`Seeded the staging test data into ${new URL(url).hostname}.`)
      } else {
        await seed(url, flag === "--fixtures-on" ? host : undefined)
        console.log(`Seeded the labelled fixtures into ${new URL(url).hostname}.`)
      }
    } else if (command === "test") testDb()
    else {
      console.error("Usage: node scripts/db.ts migrate|reset|env|passwords|seed|test")
      process.exitCode = 1
    }
  } catch (error) {
    // Only the message: a driver error can hold the connection string.
    console.error(
      error instanceof Error ? redact(error.message, url, "DATABASE_URL_ADMIN") : "Failed.",
    )
    process.exitCode = 1
  }
}
