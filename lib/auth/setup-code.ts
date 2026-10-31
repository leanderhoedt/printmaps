import "server-only"

import type { Db } from "@/lib/db/pool"

// Set-up codes (D-043): issued by `pnpm roles` (atlas_operator), stored as a hash, checked by public.setup_code_valid
// and consumed by public.register_staff_factor, so one hash rule (public.setup_code_hash) serves every step.

/** Twelve letters or digits, as the CLI prints them ("XXXX-XXXX-XXXX"); a quick check before any database call. */
export const isSetupCode = (code: string) => code.replace(/[^0-9A-Za-z]/g, "").length === 12

/** Whether this account has an unexpired set-up code matching `code`. Reads only; registration consumes it. */
export async function setupCodeValid(db: Db, userId: string, code: string) {
  const { rows } = await db.query<{ ok: boolean }>("select public.setup_code_valid($1, $2) as ok", [
    userId,
    code,
  ])
  return rows[0]?.ok === true
}
