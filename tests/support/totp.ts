import { createHmac } from "node:crypto"

// RFC 6238 TOTP (SHA-1, 30-second steps, 6 digits), as Supabase Auth and authenticator apps compute it. Test-only.
/** U-ADMIN's fixture factor (supabase/seed.sql). A well-known example secret, local fixtures only. */
export const FIXTURE_TOTP_SECRET = "JBSWY3DPEHPK3PXP" // gitleaks:allow (public test fixture)

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

function fromBase32(text: string): Buffer {
  let bits = ""
  for (const char of text.replace(/=+$/, "").toUpperCase()) {
    const value = ALPHABET.indexOf(char)
    if (value < 0) throw new Error("Not a base32 secret")
    bits += value.toString(2).padStart(5, "0")
  }
  return Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)))
}

/** The 6-digit code for a base32 secret at a time in milliseconds. */
export function totp(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)))
  const hmac = createHmac("sha1", fromBase32(secret)).update(counter).digest()
  const offset = hmac[hmac.length - 1]! & 0xf
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0")
}
