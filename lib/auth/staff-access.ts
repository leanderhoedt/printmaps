// Who may use /admin (tickets 16 and 84, FR-053.3–5, D-043). A pure decision over the verified session: the caller
// reads the roles from role_assignments, whether the account's factor was registered with an operator's set-up code
// (staff_factors), and whether this session entered a code (staff_step_ups). Metadata never counts (FR-053.2).

/** An admin session lasts at most 12 hours from sign-in (FR-053.5); then the person signs in again. */
export const ADMIN_SESSION_SECONDS = 12 * 3600

const STAFF_ROLES = ["editor", "admin"] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

export type StaffSessionFacts = {
  userId: string | null
  roles: string[]
  /** The account's TOTP factor was registered with a set-up code (staff_factors). */
  hasRegisteredFactor: boolean
  /** When this session signed in, in seconds. */
  signedInAt?: number
  /** This session entered a code from the factor (staff_step_ups). */
  steppedUp?: boolean
}

export type StaffAccess =
  | { status: "signed_out" }
  | { status: "no_role" }
  | { status: "expired" }
  | { status: "needs_mfa"; enrolled: boolean }
  | { status: "allowed"; roles: StaffRole[]; expiresAt: number }

export function staffAccess(facts: StaffSessionFacts, now: number): StaffAccess {
  if (!facts.userId) return { status: "signed_out" }
  const roles = STAFF_ROLES.filter((r) => facts.roles.includes(r))
  if (!roles.length) return { status: "no_role" }
  // Without a sign-in time the session's age is unknown, so it counts as expired.
  if (facts.signedInAt === undefined) return { status: "expired" }
  const expiresAt = facts.signedInAt + ADMIN_SESSION_SECONDS
  if (now > expiresAt) return { status: "expired" }
  // A step-up counts only while its factor is still registered.
  if (!facts.steppedUp || !facts.hasRegisteredFactor)
    return { status: "needs_mfa", enrolled: facts.hasRegisteredFactor }
  return { status: "allowed", roles, expiresAt }
}
