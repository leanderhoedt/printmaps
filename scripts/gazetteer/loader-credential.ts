// `pnpm gazetteer:credential set|lock` (docs/GAZETTEER.md "Production load"): the operator's step around a production
// load, in the operator's own terminal with the owner's connection (DATABASE_URL_ADMIN, from .env.staging.local), never
// in CI. It prints no secret and writes none to a file.
//   set   gives the gazetteer_loader role a new random password on Neon main, checks that the role logs in with it, and
//         stores its direct-host connection string as the secret GAZETTEER_LOADER_DATABASE_URL of the GitHub
//         environment gazetteer-production (through `gh`, on its standard input).
//   lock  after the load: gives the role another random password nobody keeps, and deletes that secret.
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"
import pg from "pg"

export const REPO = "leanderhoedt/printmaps"
export const ENVIRONMENT = "gazetteer-production"
export const SECRET = "GAZETTEER_LOADER_DATABASE_URL"
export const ROLE = "gazetteer_loader"

/** 48 hex characters: letters and digits only, which `pnpm db:passwords` also requires, and far over 24 long. */
export const newPassword = () => randomBytes(24).toString("hex")

/**
 * The owner's connection, as a URL, only when it is a Neon address. Its message never holds the URL, the host or the
 * password (a bad value may be a pasted connection string).
 */
export function assertNeonHost(adminUrl: string | undefined): URL {
  const refusal = new Error("DATABASE_URL_ADMIN is not a Neon address: refusing.")
  let url: URL
  try {
    url = new URL(adminUrl ?? "")
  } catch {
    throw refusal
  }
  if (!url.hostname.endsWith(".neon.tech")) throw refusal
  return url
}

/** The loader's connection: the direct host (the pooler is for the app), its own name and password, sslmode=require. */
export function loaderUrl(adminUrl: string, password: string): string {
  const url = new URL(assertNeonHost(adminUrl).toString())
  url.hostname = url.hostname.replace("-pooler", "")
  url.username = ROLE
  url.password = password
  url.search = "?sslmode=require"
  return url.toString()
}

/** A message with every connection string and every given secret (a password, a host) hidden. */
export function scrub(message: string, ...secrets: string[]): string {
  let out = message.replace(/postgres(ql)?:\/\/\S+/g, "[hidden]")
  for (const secret of secrets) if (secret.length >= 12) out = out.replaceAll(secret, "[hidden]")
  return out
}

async function setPassword(admin: URL, password: string) {
  const client = new pg.Client({
    connectionString: admin.toString(),
    connectionTimeoutMillis: 30_000,
  })
  try {
    await client.connect()
    const role = await client.query<{ rolcanlogin: boolean }>(
      "select rolcanlogin from pg_roles where rolname = $1",
      [ROLE],
    )
    if (!role.rows[0]?.rolcanlogin)
      throw new Error(`The ${ROLE} role is missing: are migrations 0052 and later applied?`)
    await client.query(`alter role ${ROLE} with login password ${client.escapeLiteral(password)}`)
  } finally {
    await client.end().catch(() => {})
  }
}

async function checkLogin(url: string) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 30_000 })
  try {
    await client.connect()
    const who = (await client.query<{ u: string }>("select current_user as u")).rows[0]?.u
    if (who !== ROLE) throw new Error("The new connection logs in as the wrong role.")
  } finally {
    await client.end().catch(() => {})
  }
}

/** `gh secret set|delete` for the environment; the value goes to its standard input, never a command line. */
function gh(args: string[], input?: string) {
  const done = spawnSync("gh", ["secret", ...args, SECRET, "--env", ENVIRONMENT, "--repo", REPO], {
    input,
    encoding: "utf8",
  })
  return { ok: done.status === 0, error: (done.stderr ?? "").trim() }
}

async function run(mode: "set" | "lock", env: NodeJS.ProcessEnv) {
  const admin = assertNeonHost(env.DATABASE_URL_ADMIN)
  const password = newPassword()
  const secrets = [password, admin.password, admin.hostname]
  try {
    await setPassword(admin, password)
    if (mode === "set") {
      const url = loaderUrl(admin.toString(), password)
      await checkLogin(url)
      console.log("The loader role logs in with the new password.")
      const stored = gh(["set"], url)
      if (!stored.ok) throw new Error(`Storing the secret failed: ${stored.error}`)
      console.log(
        `Stored ${SECRET} in the ${ENVIRONMENT} environment. Nothing was printed or saved to a file.`,
      )
    } else {
      console.log("The loader role has a random password nobody kept: it cannot log in.")
      console.log(
        gh(["delete"]).ok ? `Deleted ${SECRET}.` : "No secret to delete (or deleting it failed).",
      )
    }
  } catch (error) {
    console.error(scrub(error instanceof Error ? error.message : "Failed.", ...secrets))
    process.exitCode = 1
  }
}

// Run as a script, not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const mode = process.argv[2]
  if (mode !== "set" && mode !== "lock") {
    console.error("Usage: pnpm gazetteer:credential set|lock")
    process.exitCode = 2
  } else {
    try {
      await run(mode, process.env)
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Failed.") // assertNeonHost's own message
      process.exitCode = 1
    }
  }
}
