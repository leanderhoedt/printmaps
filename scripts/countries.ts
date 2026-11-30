// `pnpm countries list` and `pnpm countries publication <code> <closed|test|public> [--test-on <host>]` (geo-expansion
// ticket 01, ADR-0012 §2, D-084 §2): a country's publication authorization, set per database by the operator, never by a
// migration. It connects as atlas_operator (DATABASE_URL_OPERATOR, ADR-0008), whose only write to `countries` is this
// column; the database's trigger audits the change (`country.publication_changed`, with the operator's name), dates it
// and refuses it while a published listing there would not be allowed. A change publishes no draft.
// `test` lets only labelled synthetic listings publish, so it is refused unless the target is local or the operator
// names its non-production host with `--test-on <host>` (as `pnpm db:seed --fixtures-on`); `pnpm data:guard` fails for
// it anywhere else. On production, `public` is set per country after the owner's go (docs/operations/RUNBOOK.md).
import { realpathSync } from "node:fs"
import { userInfo } from "node:os"
import { fileURLToPath } from "node:url"
import postgres from "postgres"

import { ENUMS, type Enum } from "../lib/db/types.ts"
import { isLocal, targetHost } from "../lib/demo-mode.ts"
import { redact } from "./redact.ts"

export type Publication = Enum<"publication">
type Sql = postgres.Sql

/** Throws unless `value` may be set in the database at `url`: `test` only locally or on the host named with --test-on. */
export function publicationTarget(url: string, value: Publication, testOn: string | undefined) {
  if (!(ENUMS.publication as readonly string[]).includes(value))
    throw new Error(`Unknown publication "${value}": use closed, test or public.`)
  if (testOn !== undefined && value !== "test")
    throw new Error("Refusing: --test-on goes only with test.")
  if (value !== "test" || (testOn === undefined && isLocal(url))) return
  // As `pnpm db:seed --fixtures-on` (scripts/db.ts seedTarget): the caller names the URL's own single host.
  const host = targetHost(url)
  if (!host)
    throw new Error("Refusing: the URL has no single host (a host parameter would redirect it).")
  if (testOn !== host)
    throw new Error(
      `Refusing: test is only for a local or a named non-production database: pass --test-on ${host} to set it there, never for production.`,
    )
}

/** Sets a country's publication in one transaction, with the operator's name on its audit event. */
export async function setPublication(sql: Sql, code: string, value: Publication, actor: string) {
  if (!actor.trim()) throw new Error("The operator name is empty.")
  return sql.begin(async (tx) => {
    await tx`select set_config('app.actor', ${actor}, true)`
    const [row] = await tx<{ before: Publication }[]>`
      select publication as before from public.countries where code = ${code.toUpperCase()} for update`
    if (!row) throw new Error(`No country ${code.toUpperCase()} in this database.`)
    await tx`update public.countries set publication = ${value} where code = ${code.toUpperCase()}`
    return row.before
  })
}

/** Every country with its rules' name, publication and the date it was set. */
export const listCountries = (sql: Sql) =>
  sql<
    { code: string; name_en: string; publication: Publication; publication_set_on: string | null }[]
  >`
    select code, name_en, publication, publication_set_on::text from public.countries order by code`

// Run as a script, not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const url = process.env.DATABASE_URL_OPERATOR
  const [action, code, value, ...rest] = process.argv.slice(2).filter((arg) => arg !== "--")
  if (!url) {
    console.error(
      "Set DATABASE_URL_OPERATOR to the operator's connection (atlas_operator, docs/ROLES.md).",
    )
    process.exit(1)
  }
  let sql: Sql | undefined
  try {
    if (action === "list" && !code) {
      sql = postgres(url, { max: 1, onnotice: () => {} })
      for (const c of await listCountries(sql))
        console.log(
          `${c.code}\t${c.name_en}\t${c.publication}${c.publication_set_on ? ` since ${c.publication_set_on}` : ""}`,
        )
    } else if (
      action === "publication" &&
      code &&
      value &&
      (rest.length === 0 || (rest.length === 2 && rest[0] === "--test-on"))
    ) {
      publicationTarget(url, value as Publication, rest[1])
      sql = postgres(url, { max: 1, onnotice: () => {} })
      const actor = process.env.ROLES_ACTOR || userInfo().username
      const before = await setPublication(sql, code, value as Publication, actor)
      console.log(
        before === value
          ? `No change: ${code.toUpperCase()} is ${value} already.`
          : `${code.toUpperCase()}: ${before} → ${value}. No listing was published by this change.`,
      )
    } else {
      console.error(
        "Usage: pnpm countries list, or pnpm countries publication <code> <closed|test|public> [--test-on <host>]",
      )
      process.exitCode = 1
    }
  } catch (error) {
    // Only the message: a driver error can hold the connection string.
    console.error(
      error instanceof Error ? redact(error.message, url, "DATABASE_URL_OPERATOR") : "Failed.",
    )
    process.exitCode = 1
  } finally {
    await sql?.end()
  }
}
