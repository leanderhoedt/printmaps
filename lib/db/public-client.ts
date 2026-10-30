import "server-only"

import { createClient } from "@supabase/supabase-js"

import type { Database } from "./types"

/**
 * Server-side Supabase client with the public anon key: an anonymous visitor's rights exactly, so it can only read the
 * published projections and public reference data, and a mistake in a query cannot expose unpublished data (ADR-0007).
 * Reads fail fast, with a 2-second timeout and no retries: an indexed lookup answers in milliseconds, and an
 * unreachable database must give Proxy's 503 at once, not after retries (ADR-0007 amendment, F8). The trade-off: a
 * transient API error (for example a schema reload) is not retried on the server, so a page read on a cache miss shows
 * the error page and the visitor's "Try again" is the retry. Page data is cached, so such misses are rare.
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
    db: { timeout: 2_000, retry: false },
  })
}
