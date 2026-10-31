import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"

// TOTP for editor and admin step-up (ticket 84, FR-053.4, D-043): RFC 6238 with SHA-1, 30-second steps and 6 digits,
// as every authenticator app computes it. One step of clock drift either way; a code from a step at or before the last
// one used is refused, so a code works once.

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
const STEP_MS = 30_000

function fromBase32(text: string): Buffer {
  let bits = ""
  for (const char of text.replace(/=+$/, "").toUpperCase()) {
    const value = ALPHABET.indexOf(char)
    if (value < 0) throw new Error("Not a base32 secret")
    bits += value.toString(2).padStart(5, "0")
  }
  return Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)))
}

const codeAt = (key: Buffer, step: number) => {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const hmac = createHmac("sha1", key).update(counter).digest()
  const offset = hmac[hmac.length - 1]! & 0xf
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0")
}

/** The 6-digit code for a base32 secret at a time in milliseconds. */
export const totp = (secret: string, at = Date.now()) =>
  codeAt(fromBase32(secret), Math.floor(at / STEP_MS))

/** The step a valid, unused code belongs to, or null. `lastStep` is the last step this factor accepted. */
export function verifyTotp(
  secret: string,
  code: string,
  at: number,
  lastStep: number | null,
): number | null {
  if (!/^\d{6}$/.test(code)) return null
  const key = fromBase32(secret)
  const now = Math.floor(at / STEP_MS)
  for (const step of [now - 1, now, now + 1]) {
    if (lastStep !== null && step <= lastStep) continue
    if (timingSafeEqual(Buffer.from(codeAt(key, step)), Buffer.from(code))) return step
  }
  return null
}

/** A new 160-bit secret in base32 (RFC 4226's recommended length). */
export function generateSecret(): string {
  const bytes = randomBytes(20)
  let bits = ""
  for (const byte of bytes) bits += byte.toString(2).padStart(8, "0")
  return bits
    .match(/.{5}/g)!
    .map((b) => ALPHABET[parseInt(b, 2)])
    .join("")
}

/** The otpauth:// URI an authenticator app reads from the QR code. */
export const otpauthUri = (secret: string, account: string, issuer = "Print Shop Atlas") =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}` +
  `&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`
