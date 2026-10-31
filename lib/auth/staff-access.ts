// Who may use /admin (ticket 16, FR-053.3–5, D-043). A pure decision over the verified session: the caller reads the
// roles from role_assignments, the assurance level and methods from the verified access token, and whether the user has
// a verified TOTP factor registered with an operator's set-up code (staff_factors). Metadata never counts (FR-053.2).

/** An admin session lasts at most 12 hours from sign-in (FR-053.5); then the person signs in again. */
export const ADMIN_SESSION_SECONDS = 12 * 3600

const STAFF_ROLES = ["editor", "admin"] as const
export type StaffRole = (typeof STAFF_ROLES)[number]

export type StaffSessionFacts = {
  userId: string | null
  roles: string[]
  /** A verified TOTP factor registered with a set-up code (staff_factors). */
  hasRegisteredFactor: boolean
  /** A verified TOTP factor that no set-up code registered (added straight through Supabase Auth). */
  hasPendingFactor?: boolean
  /** The token's `aal` claim. */
  aal?: string
  /** The token's `amr` claim: each method used in this session, with its time in seconds. */
  amr?: { method: string; timestamp: number }[]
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
  // The session began with its first method; without methods its age is unknown, so it counts as expired.
  const amr = facts.amr ?? []
  if (!amr.length) return { status: "expired" }
  const expiresAt = Math.min(...amr.map((m) => m.timestamp)) + ADMIN_SESSION_SECONDS
  if (now > expiresAt) return { status: "expired" }
  // A factor nobody registered blocks access until it is registered or reset: its codes would also say totp in amr.
  if (facts.hasPendingFactor) return { status: "needs_mfa", enrolled: false }
  // A token minted before its factor was removed still says aal2, so the registered factor must still exist.
  if (facts.aal !== "aal2" || !amr.some((m) => m.method === "totp") || !facts.hasRegisteredFactor)
    return { status: "needs_mfa", enrolled: facts.hasRegisteredFactor }
  return { status: "allowed", roles, expiresAt }
}
