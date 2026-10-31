import { describe, expect, it } from "vitest"

import { ADMIN_SESSION_SECONDS, staffAccess } from "../../lib/auth/staff-access"

// Tickets 16 and 84 (FR-053.3–5, TEST-SEAMS S4): who may use /admin. The inputs come from the verified session: the
// user's roles (role_assignments), the registered factor, the session's sign-in time and its step-up.
const NOW = Date.parse("2026-10-31T12:00:00Z") / 1000
const at = (hoursAgo: number) => NOW - hoursAgo * 3600
const editor = { userId: "u1", roles: ["editor"], hasRegisteredFactor: true, signedInAt: at(1) }

describe("staffAccess", () => {
  it("refuses a visitor without a session", () => {
    expect(staffAccess({ userId: null, roles: [], hasRegisteredFactor: false }, NOW)).toEqual({
      status: "signed_out",
    })
  })

  it("refuses an account without an editor or admin role; other strings confer nothing", () => {
    for (const roles of [[], ["owner"], ["Admin"], ["service_role"]])
      expect(staffAccess({ ...editor, roles, steppedUp: true }, NOW).status).toBe("no_role")
  })

  it("asks an editor without a second factor to enrol, and one with a factor to verify it", () => {
    expect(staffAccess({ ...editor, hasRegisteredFactor: false }, NOW)).toEqual({
      status: "needs_mfa",
      enrolled: false,
    })
    expect(staffAccess(editor, NOW)).toEqual({ status: "needs_mfa", enrolled: true })
  })

  it("allows an editor whose session entered a code, until 12 hours after sign-in", () => {
    expect(staffAccess({ ...editor, signedInAt: at(3), steppedUp: true }, NOW)).toEqual({
      status: "allowed",
      roles: ["editor"],
      expiresAt: at(3) + 12 * 3600,
    })
    expect(ADMIN_SESSION_SECONDS).toBe(12 * 3600)
  })

  it("asks for a new sign-in once the session is older than 12 hours, even with a code", () => {
    expect(staffAccess({ ...editor, signedInAt: at(12) - 1, steppedUp: true }, NOW)).toEqual({
      status: "expired",
    })
    // Exactly 12 hours is still inside.
    expect(staffAccess({ ...editor, signedInAt: at(12), steppedUp: true }, NOW).status).toBe(
      "allowed",
    )
  })

  it("fails closed when the sign-in time is unknown", () => {
    expect(staffAccess({ ...editor, signedInAt: undefined, steppedUp: true }, NOW).status).toBe(
      "expired",
    )
  })

  it("refuses a stepped-up session once its factor is no longer registered", () => {
    expect(staffAccess({ ...editor, hasRegisteredFactor: false, steppedUp: true }, NOW)).toEqual({
      status: "needs_mfa",
      enrolled: false,
    })
  })
})
