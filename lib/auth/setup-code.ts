import "server-only"

import { serviceDb } from "@/lib/db/service-client"

// Set-up codes (D-043): issued by `pnpm roles` over the privileged connection, stored as a hash, checked by
// public.setup_code_valid and consumed by public.register_staff_factor (one hash rule, public.setup_code_hash).

/** Twelve letters or digits, as the CLI prints them ("XXXX-XXXX-XXXX"); a quick check before any database call. */
export const isSetupCode = (code: string) => code.replace(/[^0-9A-Za-z]/g, "").length === 12

/** Whether this account has an unexpired set-up code matching `code`. Reads only; registration consumes it. */
export async function setupCodeValid(userId: string, code: string) {
  const { data, error } = await serviceDb().rpc("setup_code_valid", {
    account: userId,
    setup_code: code,
  })
  if (error) console.error("Set-up code check failed:", error.message)
  return data === true
}
