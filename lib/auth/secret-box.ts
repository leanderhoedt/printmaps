import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

// Secrets at rest (ticket 84, D-043, ADR-0008): AES-256-GCM with MFA_ENCRYPTION_KEY (32 random bytes, base64). A box is
// "v1.<nonce>.<tag>.<ciphertext>" in base64url; a changed box or another key fails to open instead of decrypting to
// something else.

const keyOf = (base64: string) => {
  const key = Buffer.from(base64, "base64")
  if (key.length !== 32) throw new Error("MFA_ENCRYPTION_KEY must be 32 bytes, base64-encoded")
  return key
}

export function seal(plain: string, key: string): string {
  const nonce = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", keyOf(key), nonce)
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  return ["v1", nonce, cipher.getAuthTag(), ciphertext]
    .map((p) => (typeof p === "string" ? p : p.toString("base64url")))
    .join(".")
}

export function open(box: string, key: string): string {
  const [version, nonce, tag, ciphertext] = box.split(".")
  if (version !== "v1" || !nonce || !tag || ciphertext === undefined)
    throw new Error("Not a sealed secret")
  const decipher = createDecipheriv("aes-256-gcm", keyOf(key), Buffer.from(nonce, "base64url"))
  decipher.setAuthTag(Buffer.from(tag, "base64url"))
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8")
}
