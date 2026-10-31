// `pnpm data:guard` (ticket 06, FR-050, FR-049): outside demo mode the database holds no published demo shop, no place
// from the labelled fixture gazetteer and no fixture account (supabase/seed.sql). Run it against a database before any deployment
// (ticket 66). It reads with the service role and writes nothing.
import { realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "../lib/db/types"
import { demoModeProblem, isDemoMode } from "../lib/demo-mode.ts"

export const FIXTURE_GAZETTEER_SOURCE = "b0000000-0000-4000-8000-000000000002"
export const FIXTURE_ACCOUNT_DOMAIN = "fixtures.example.test"

/**
 * Whether to check: only the labelled local demo (DEMO_MODE=true with a local site and database) may hold demo data.
 * DEMO_MODE alone, which every .env.local sets, never skips the check against another database.
 */
export const guardMode = (env: Record<string, string | undefined>): "skip" | "check" =>
  isDemoMode(env.DEMO_MODE) && !demoModeProblem(env) ? "skip" : "check"

/** Each piece of demo data that must not be in a database outside demo mode. */
export async function demoDataProblems(db: SupabaseClient<Database>): Promise<string[]> {
  const [shops, places] = await Promise.all([
    db
      .from("shops")
      .select("slug")
      .eq("is_demo", true)
      .eq("listing_status", "published")
      .order("slug"),
    db.from("places").select("slug").eq("source_id", FIXTURE_GAZETTEER_SOURCE).order("slug"),
  ])
  const error = shops.error ?? places.error
  if (error) throw new Error(`Reading the database failed: ${error.message}`)
  // The fixture accounts (ticket 10) carry roles; one left behind in a hosted project would be an admin nobody owns.
  const accounts: { email?: string }[] = []
  for (let page = 1; ; page++) {
    const { data, error: listError } = await db.auth.admin.listUsers({ page, perPage: 1000 })
    if (listError) throw new Error(`Reading the accounts failed: ${listError.message}`)
    accounts.push(...data.users)
    if (data.users.length < 1000) break
  }
  return [
    ...(shops.data ?? []).map((s) => `published demo shop "${s.slug}"`),
    ...(places.data ?? []).map((p) => `fixture place "${p.slug}"`),
    ...accounts
      .filter((u) => u.email?.endsWith(`@${FIXTURE_ACCOUNT_DOMAIN}`))
      .map((u) => `fixture account "${u.email}"`)
      .sort(),
  ]
}

// Run as a script, not when a test imports the module.
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.")
    process.exit(1)
  }
  if (guardMode(process.env) === "skip") {
    console.log("Local demo: demo data is expected here; nothing to check.")
    process.exit(0)
  }
  const db = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const problems = await demoDataProblems(db)
  if (problems.length) {
    console.error(`Demo data outside demo mode (ticket 06):\n- ${problems.join("\n- ")}`)
    process.exit(1)
  }
  console.log("No demo data.")
}
