import { describe, expect, it } from "vitest"

import { redact } from "../../scripts/redact"

// The operator scripts' error messages (ADR-0008): never the connection string, nor its password alone.
describe("redact", () => {
  const url = "postgres://gazetteer_loader:Zq8sV3nX0pLk7w2T@db.example.test:5432/atlas"
  it("replaces the URL by its variable's name, and a long password wherever it appears", () => {
    expect(redact(`could not connect to ${url}`, url, "DATABASE_URL_LOADER")).toBe(
      "could not connect to <DATABASE_URL_LOADER>",
    )
    expect(redact("password Zq8sV3nX0pLk7w2T was refused", url, "DATABASE_URL_LOADER")).toBe(
      "password <password> was refused",
    )
  })
  it("leaves a message alone without a URL, and keeps a short local password's word", () => {
    expect(redact("Failed.", undefined, "DATABASE_URL_LOADER")).toBe("Failed.")
    expect(
      redact("pg_prove -U postgres", "postgres://postgres:postgres@127.0.0.1/atlas", "X"),
    ).toBe("pg_prove -U postgres")
  })
})

describe("redact with a malformed escape in the password", () => {
  it("still hides the raw password when decoding it fails", () => {
    const url = "postgres://u:Ab%zz9xQ7mK2pL5@db.example.test/atlas"
    expect(redact("auth failed for Ab%zz9xQ7mK2pL5", url, "DATABASE_URL_LOADER")).toBe(
      "auth failed for <password>",
    )
  })
})

describe("redact hides the host as well", () => {
  const url =
    "postgres://gazetteer_loader:Zq8sV3nX0pLk7w2T@ep-cool-123.eu-central-1.aws.neon.tech/neondb?sslmode=require"
  it("replaces a hosted database's name, and leaves a local host alone", () => {
    expect(redact("getaddrinfo ENOTFOUND ep-cool-123.eu-central-1.aws.neon.tech", url, "X")).toBe(
      "getaddrinfo ENOTFOUND <host>",
    )
    expect(
      redact("connect ECONNREFUSED 127.0.0.1:55432", "postgres://u:p@127.0.0.1:55432/atlas", "X"),
    ).toBe("connect ECONNREFUSED 127.0.0.1:55432")
  })
  it("hides the host even when the password is short", () => {
    expect(
      redact("ENOTFOUND db.example.test", "postgres://u:short@db.example.test/atlas", "X"),
    ).toBe("ENOTFOUND <host>")
  })
})
