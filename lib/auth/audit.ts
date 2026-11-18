import "server-only"

import { appDb } from "@/lib/db/pool"
import { report } from "@/lib/monitoring"

// Account audit events (ticket 16, FR-053.6, D-043): staff sign-ins, and second-factor codes entered at /admin/mfa,
// written by the server as atlas_app, which may insert audit rows but never change or delete them
// (ticket 10). Factor registrations and removals are written by the staff_factors trigger, role changes by the
// role_assignments trigger, resets by the CLI. The actor and subject are the account's id; no address is stored.
export type AccountEvent = "auth.signed_in" | "mfa.verified" | "mfa.failed"

export async function auditAccount(
  action: AccountEvent,
  userId: string,
  details: Record<string, string> = {},
) {
  // The account action has already happened; a lost event is reported for operations, not hidden.
  await appDb()
    .query(
      "insert into public.audit_events (actor, action, subject_user, details) values ($1, $2, $3, $4)",
      [userId, action, userId, details],
    )
    .catch((error: Error) => report({ event: "audit_not_written", action, detail: error.message }))
}
