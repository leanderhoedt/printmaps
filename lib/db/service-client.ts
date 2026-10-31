import "server-only"

import { createClient } from "@supabase/supabase-js"

import { fetchWithTimeout } from "@/lib/auth/server"

import type { Database } from "./supabase-types"

/**
 * Server-only Supabase client with the service-role key, which bypasses RLS. Only for system work that no visitor role
 * may do itself: today, creating sign-in links and accounts and counting sign-in requests (ticket 07, D-037), and
 * writing nominations, consents and their request counts (ticket 26, D-040), and, for staff, writing account audit events and checking and registering set-up codes (ticket 16, D-043). Never for page reads, or for reading what
 * the public client can read (ADR-0007 §1). Fails fast like the public client (ADR-0007 F8).
 */
export function serviceDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key)
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (local: pnpm db:env).",
    )
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { timeout: 5_000, retry: false },
    global: { fetch: fetchWithTimeout },
  })
}
