import { describe, expect, it } from "vitest"

import { ADMIN_SESSION_SECONDS, staffAccess } from "../../lib/auth/staff-access"

// Ticket 16 (FR-053.3–5, TEST-SEAMS S4): who may use /admin. The inputs come from the verified session: the user's
// roles (role_assignments), the token's assurance level and authentication methods, and the user's verified factors.
const NOW = Date.parse("2026-10-31T12:00:00Z") / 1000
const at = (hoursAgo: number) => NOW - hoursAgo * 3600
const editor = { userId: "u1", roles: ["editor"], hasRegisteredFactor: true }

describe("staffAccess", () => {
  it("refuses a visitor without a session", () => {
    expect(staffAccess({ userId: null, roles: [], hasRegisteredFactor: false }, NOW)).toEqual({
      status: "signed_out",
    })
  })

  it("refuses an account without an editor or admin role; other strings confer nothing", () => {
    for (const roles of [[], ["owner"], ["Admin"], ["service_role"]])
      expect(
        staffAccess(
          {
            userId: "u1",
            roles,
            hasRegisteredFactor: true,
            aal: "aal2",
            amr: [{ method: "totp", timestamp: at(1) }],
          },
          NOW,
        ).status,
      ).toBe("no_role")
  })

  it("asks an editor without a second factor to enrol, and one with a factor to verify it", () => {
    const amr = [{ method: "otp", timestamp: at(1) }]
    expect(staffAccess({ ...editor, hasRegisteredFactor: false, aal: "aal1", amr }, NOW)).toEqual({
      status: "needs_mfa",
      enrolled: false,
    })
    expect(staffAccess({ ...editor, aal: "aal1", amr }, NOW)).toEqual({
      status: "needs_mfa",
      enrolled: true,
    })
  })

  it("allows an editor whose session was verified with TOTP, until 12 hours after sign-in", () => {
    const amr = [
      { method: "totp", timestamp: at(2) },
      { method: "otp", timestamp: at(3) },
    ]
    expect(staffAccess({ ...editor, aal: "aal2", amr }, NOW)).toEqual({
      status: "allowed",
      roles: ["editor"],
      expiresAt: at(3) + 12 * 3600,
    })
    expect(ADMIN_SESSION_SECONDS).toBe(12 * 3600)
  })

  it("asks for a new sign-in once the session is older than 12 hours, even with TOTP", () => {
    const amr = [
      { method: "totp", timestamp: at(1) },
      { method: "otp", timestamp: at(12) - 1 },
    ]
    expect(staffAccess({ ...editor, aal: "aal2", amr }, NOW)).toEqual({ status: "expired" })
    // Exactly 12 hours is still inside.
    expect(
      staffAccess({ ...editor, aal: "aal2", amr: [{ method: "totp", timestamp: at(12) }] }, NOW)
        .status,
    ).toBe("allowed")
  })

  it("fails closed when the token has no methods, or claims aal2 without a TOTP method", () => {
    expect(staffAccess({ ...editor, aal: "aal2" }, NOW).status).toBe("expired")
    expect(staffAccess({ ...editor, aal: "aal2", amr: [] }, NOW).status).toBe("expired")
    expect(
      staffAccess({ ...editor, aal: "aal2", amr: [{ method: "otp", timestamp: at(1) }] }, NOW),
    ).toEqual({ status: "needs_mfa", enrolled: true })
  })

  it("refuses a session whose token still says aal2 after its factor was removed", () => {
    const amr = [{ method: "totp", timestamp: at(1) }]
    expect(staffAccess({ ...editor, hasRegisteredFactor: false, aal: "aal2", amr }, NOW)).toEqual({
      status: "needs_mfa",
      enrolled: false,
    })
  })

  it("refuses while an unregistered factor exists, even beside a registered one entered this session", () => {
    const amr = [{ method: "totp", timestamp: at(1) }]
    expect(staffAccess({ ...editor, hasPendingFactor: true, aal: "aal2", amr }, NOW)).toEqual({
      status: "needs_mfa",
      enrolled: false,
    })
  })
})
