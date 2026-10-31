import { randomBytes } from "node:crypto"
import { describe, expect, it } from "vitest"

import { open, seal } from "../../lib/auth/secret-box"

// D-043 / ADR-0008 (ticket 84): TOTP secrets are encrypted at rest with AES-256-GCM; the database never holds them in
// clear, and a changed ciphertext or the wrong key fails instead of decrypting to something else.
const key = randomBytes(32).toString("base64")

describe("secret box", () => {
  it("round-trips, with a fresh nonce each time", () => {
    const a = seal("JBSWY3DPEHPK3PXP", key)
    expect(a).toMatch(/^v1\./)
    expect(a).not.toContain("JBSWY3DPEHPK3PXP")
    expect(seal("JBSWY3DPEHPK3PXP", key)).not.toBe(a)
    expect(open(a, key)).toBe("JBSWY3DPEHPK3PXP")
  })

  it("refuses a tampered box, another key, and a key of the wrong length", () => {
    const box = seal("secret", key)
    const parts = box.split(".")
    parts[3] = Buffer.from("tampered").toString("base64url")
    expect(() => open(parts.join("."), key)).toThrow()
    expect(() => open(box, randomBytes(32).toString("base64"))).toThrow()
    expect(() => seal("secret", randomBytes(16).toString("base64"))).toThrow(/32 bytes/)
  })
})
