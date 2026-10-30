import "server-only"

import { createClient } from "@supabase/supabase-js"

import type { Database } from "./types"

/**
 * Server-side Supabase client with the public anon key: an anonymous visitor's rights exactly, so it can only read the
 * published projections and public reference data, and a mistake in a query cannot expose unpublished data (ADR-0007).
 */
export function publicDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key)
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (local: pnpm db:env).",
    )
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
