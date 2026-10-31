// `pnpm data:guard` (ticket 06, FR-050, FR-049): outside demo mode the database holds no published demo shop, no place
// from the labelled fixture gazetteer and no fixture account (db/seed.sql). Run it against a database before any deployment
// (ticket 66). It reads with the service role and writes nothing.
import { realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"
import pg from "pg"

import { demoModeProblem, isDemoMode, isLocal } from "../lib/demo-mode.ts"

export const FIXTURE_GAZETTEER_SOURCE = "b0000000-0000-4000-8000-000000000002"
export const FIXTURE_ACCOUNT_DOMAIN = "fixtures.example.test"

/**
 * Whether to check: only the labelled local demo (DEMO_MODE=true with a local site and database) may hold demo data.
 * DEMO_MODE alone, which every .env.local sets, never skips the check against another database.
 */
export const guardMode = (env: Record<string, string | undefined>): "skip" | "check" =>
  isDemoMode(env.DEMO_MODE) && !demoModeProblem(env) && isLocal(env.DATABASE_URL_ADMIN)
    ? "skip"
    : "check"

/** Each piece of demo data that must not be in a database outside demo mode. */
export async function demoDataProblems(db: pg.Pool | pg.Client): Promise<string[]> {
  const [shops, places, accounts] = await Promise.all([
    db.query<{ slug: string }>(
      "select slug from public.shops where is_demo and listing_status = 'published' order by slug",
    ),
    db.query<{ slug: string }>(
      "select slug from public.places where source_id = $1 order by slug",
      [FIXTURE_GAZETTEER_SOURCE],
    ),
    // The fixture accounts (ticket 10) carry roles; one left behind in a hosted database would be an admin nobody owns.
    db.query<{ email: string }>(
      `select email from auth."user" where email like $1 order by email`,
      [`%@${FIXTURE_ACCOUNT_DOMAIN}`],
    ),
  ]).catch((error: Error) => {
    throw new Error(`Reading the database failed: ${error.message}`)
  })
  return [
    ...shops.rows.map((s) => `published demo shop "${s.slug}"`),
    ...places.rows.map((p) => `fixture place "${p.slug}"`),
    ...accounts.rows.map((u) => `fixture account "${u.email}"`),
  ]
}

// Run as a script, not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const url = process.env.DATABASE_URL_ADMIN
  if (!url) {
    console.error("Set DATABASE_URL_ADMIN to the database to check.")
    process.exit(1)
  }
  if (guardMode(process.env) === "skip") {
    console.log("Local demo: demo data is expected here; nothing to check.")
    process.exit(0)
  }
  const db = new pg.Client({ connectionString: url })
  await db.connect()
  const problems = await demoDataProblems(db).finally(() => db.end())
  if (problems.length) {
    console.error(`Demo data outside demo mode (ticket 06):\n- ${problems.join("\n- ")}`)
    process.exit(1)
  }
  console.log("No demo data.")
}
