import "server-only"

import { serviceDb } from "@/lib/db/service-client"

// Account audit events (ticket 16, FR-053.6, D-043): staff sign-ins, and second-factor codes entered at /admin/mfa,
// written by the server with the request-handling role, which may insert audit rows but never change or delete them
// (ticket 10). Factor registrations and removals are written by the staff_factors trigger, role changes by the
// role_assignments trigger, resets by the CLI. The actor and subject are the account's id; no address is stored.
export type AccountEvent = "auth.signed_in" | "mfa.verified" | "mfa.failed"

export async function auditAccount(
  action: AccountEvent,
  userId: string,
  details: Record<string, string> = {},
) {
  const { error } = await serviceDb()
    .from("audit_events")
    .insert({ actor: userId, action, subject_user: userId, details })
  // The account action has already happened; a lost event is reported for operations, not hidden.
  if (error) console.error(`Audit event ${action} not written:`, error.message)
}
