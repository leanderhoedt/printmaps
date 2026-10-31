import { describe, expect, it } from "vitest"

import { generateSecret, otpauthUri, totp, verifyTotp } from "../../lib/auth/totp"

// FR-053.4, D-043 on the new stack (ticket 84): RFC 6238 codes (SHA-1, 30 s, 6 digits), one step of clock drift either
// way, and no code accepted twice: a step at or before the last one used is refused.
const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" // base32 of "12345678901234567890" // gitleaks:allow

describe("totp", () => {
  it("matches the RFC 6238 test vectors", () => {
    expect(totp(RFC_SECRET, 59_000)).toBe("287082")
    expect(totp(RFC_SECRET, 1_111_111_109_000)).toBe("081804")
    expect(totp(RFC_SECRET, 20_000_000_000_000)).toBe("353130")
  })

  it("accepts the current code and one step either side, and returns the step used", () => {
    const at = 1_111_111_109_000 // step 37037036
    expect(verifyTotp(RFC_SECRET, totp(RFC_SECRET, at), at, null)).toBe(37037036)
    expect(verifyTotp(RFC_SECRET, totp(RFC_SECRET, at - 30_000), at, null)).toBe(37037035)
    expect(verifyTotp(RFC_SECRET, totp(RFC_SECRET, at + 30_000), at, null)).toBe(37037037)
    expect(verifyTotp(RFC_SECRET, totp(RFC_SECRET, at - 60_000), at, null)).toBeNull()
    expect(verifyTotp(RFC_SECRET, "000000", at, null)).toBeNull()
    expect(verifyTotp(RFC_SECRET, "12345", at, null)).toBeNull()
  })

  it("refuses a code from a step already used, so a code cannot be replayed", () => {
    const at = 1_111_111_109_000
    const code = totp(RFC_SECRET, at)
    expect(verifyTotp(RFC_SECRET, code, at, 37037036)).toBeNull()
    expect(verifyTotp(RFC_SECRET, totp(RFC_SECRET, at - 30_000), at, 37037035)).toBeNull()
    expect(verifyTotp(RFC_SECRET, totp(RFC_SECRET, at + 30_000), at, 37037036)).toBe(37037037)
  })

  it("makes 160-bit base32 secrets and an otpauth URI for authenticator apps", () => {
    const secret = generateSecret()
    expect(secret).toMatch(/^[A-Z2-7]{32}$/)
    expect(generateSecret()).not.toBe(secret)
    expect(otpauthUri(secret, "editor@example.test", "Print Shop Atlas")).toBe(
      `otpauth://totp/Print%20Shop%20Atlas:editor%40example.test?secret=${secret}&issuer=Print%20Shop%20Atlas&algorithm=SHA1&digits=6&period=30`,
    )
  })
})
