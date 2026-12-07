import { describe, expect, it } from "vitest"

import {
  assertNeonHost,
  loaderUrl,
  newPassword,
  scrub,
} from "../../scripts/gazetteer/loader-credential"

// The pure parts of the operator tool (`pnpm gazetteer:credential set|lock`): it is never run here, there is no database
// and no secret in these tests.
const OWNER_PASSWORD = "Owner-pw-0123456789abcdef" // gitleaks:allow (a made-up test password)
const admin = `postgresql://neondb_owner:${OWNER_PASSWORD}@ep-cool-123-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require`

describe("the loader's connection", () => {
  it("is the direct host (no pooler), the loader's own name and password, and sslmode=require", () => {
    const password = newPassword()
    const url = new URL(loaderUrl(admin, password))
    expect(url.hostname).toBe("ep-cool-123.eu-central-1.aws.neon.tech")
    expect(url.username).toBe("gazetteer_loader")
    expect(url.password).toBe(password)
    expect(url.pathname).toBe("/neondb")
    expect(url.search).toBe("?sslmode=require")
    expect(url.toString()).not.toContain(OWNER_PASSWORD)
    expect(url.toString()).not.toContain("neondb_owner")
  })

  it("makes a long random password of letters and digits only (db:passwords' rule)", () => {
    const [a, b] = [newPassword(), newPassword()]
    expect(a).toMatch(/^[0-9a-f]{48}$/)
    expect(a).not.toBe(b)
  })
})

describe("the owner's connection must be a Neon address", () => {
  it("accepts a Neon host, pooled or direct", () => {
    expect(assertNeonHost(admin).hostname).toBe("ep-cool-123-pooler.eu-central-1.aws.neon.tech")
    expect(() => assertNeonHost(admin.replace("-pooler", ""))).not.toThrow()
  })

  it("refuses any other host, an unset value and a value that is no URL, naming neither the URL nor the password", () => {
    const other = `postgres://neondb_owner:${OWNER_PASSWORD}@db.example.com:5432/neondb`
    for (const bad of [
      other,
      `postgres://u:${OWNER_PASSWORD}@neon.tech.evil.test/x`,
      undefined,
      `not a url ${OWNER_PASSWORD}`,
    ]) {
      let message = ""
      try {
        assertNeonHost(bad)
      } catch (error) {
        message = (error as Error).message
      }
      expect(message, String(bad)).toContain("not a Neon address")
      expect(message).not.toContain(OWNER_PASSWORD)
      expect(message).not.toContain("example.com")
      expect(message).not.toContain("evil.test")
    }
  })
})

describe("error text", () => {
  it("never holds a connection string or a password", () => {
    const password = newPassword()
    const url = loaderUrl(admin, password)
    const message = scrub(
      `connect failed for ${url} and ${admin}; the password ${password} / ${OWNER_PASSWORD} was refused`,
      password,
      OWNER_PASSWORD,
    )
    for (const secret of [url, admin, password, OWNER_PASSWORD, "neon.tech"])
      expect(message).not.toContain(secret)
    expect(message).toContain("[hidden]")
  })
})
