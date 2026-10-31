import { describe, expect, it } from "vitest"

import { totp } from "../support/totp"

// FR-053.7: tests compute TOTP codes from a fixture secret, with no external service. RFC 6238 appendix B (SHA-1),
// truncated to the 6 digits Supabase Auth uses.
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" // base32 of "12345678901234567890" // gitleaks:allow

describe("totp", () => {
  it("matches the RFC 6238 test vectors", () => {
    expect(totp(RFC_SECRET, 59_000)).toBe("287082")
    expect(totp(RFC_SECRET, 1_111_111_109_000)).toBe("081804")
    expect(totp(RFC_SECRET, 20_000_000_000_000)).toBe("353130")
  })
})
