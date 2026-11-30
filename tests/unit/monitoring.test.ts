import { afterEach, describe, expect, it, vi } from "vitest"

import { redact, redactHeaders, redactPath, report } from "../../lib/monitoring"

// Ticket 66 ("the monitoring adapter redacts personal data"): what leaves a server report holds no address, phone, IP,
// token, credential, database URL, query string or non-allow-listed header.
describe("monitoring redaction", () => {
  afterEach(() => vi.restoreAllMocks())

  it("redacts personal data and secrets in text", () => {
    const text =
      "Failed for jan.peeters@example.be from 81.82.83.84 / 2a02:1810:4d00::1, phone +32 9 123 45 67, " +
      "token=abc.def secret=xyz Authorization: Bearer eyJhbGciOi.payload.sig " +
      "postgresql://atlas_app:pw@ep-x.neon.tech/atlas?sslmode=require"
    const out = redact(text)
    for (const leaked of [
      "jan.peeters@example.be",
      "81.82.83.84",
      "2a02:1810",
      "+32 9 123 45 67",
      "abc.def",
      "xyz",
      "eyJhbGciOi",
      "atlas_app:pw",
    ])
      expect(out, leaked).not.toContain(leaked)
    expect(out).toContain("[email]")
    expect(out).toContain("[database url]")
  })

  it("closes the gaps the review found, and leaves times and ids alone", () => {
    const text =
      "session_token=s1 access_token=a2 api_key=k3 at 0471 12 34 56 or 09 123 45 67 from 2a02:a03f::9b7e " +
      "with eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl on /explore?q=riso at 19:16:42 for d0000000-0000-4000-8000-000000000011"
    const out = redact(text)
    for (const leaked of [
      "s1",
      "a2",
      "k3",
      "0471 12 34 56",
      "09 123 45 67",
      "2a02:a03f",
      "eyJhbGci",
      "q=riso",
    ])
      expect(out, leaked).not.toContain(leaked)
    expect(out).toContain("19:16:42")
    expect(out).toContain("d0000000-0000-4000-8000-000000000011")
    expect(out).toContain("/explore?[query]")
  })

  // Geo-expansion ticket 06 (ADR-0012 §7): national forms beyond Belgium's.
  it.each([
    "010 123 4567", // NL
    "06-12345678",
    "06 12345678",
    "621 123 456", // LU, no trunk prefix
    "26 12 34 56",
    "(212) 555-0100", // NANP
    "212-555-0100",
    "212.555.0100",
    "212 555 0100",
    "1-212-555-0100",
    "06 1234 5678", // Italy, the 0 kept
    "333 123 4567",
    "020 7946 0000", // UK
    "0161 496 0000",
    "07700 900123",
    "+44 (0)20 7946 0000",
    "0471123456", // without separators, from the trunk 0
    "0612345678",
  ])("redacts the phone number %s", (phone) => {
    const out = redact(`Proposal failed for ${phone}, retrying`)
    expect(out).toBe("Proposal failed for [phone], retrying")
  })

  it("leaves dates, times, durations and ids alone", () => {
    const text =
      "at 2026-11-30T19:16:42.123Z (30.11.2026, 01-12-2026, 2026/11/30) run 46451028236 took 1234 ms, code 22023, " +
      "listing d0000000-0000-4000-8000-000000000011, version 1.13.16, row 12 of 250, on 30 11 2026, " +
      "rows 10 20 30, total 12 345 678"
    expect(redact(text)).toBe(text)
  })

  it("drops query strings and keeps only allow-listed headers", () => {
    expect(redactPath("/explore?q=riso&bbox=3.68,51.02,3.78,51.08")).toBe("/explore?[query]")
    expect(
      redactHeaders({
        "user-agent": "Mozilla/5.0",
        cookie: "better-auth.session_token=secret",
        "x-forwarded-for": "81.82.83.84",
        authorization: "Bearer x",
      }),
    ).toEqual({ "user-agent": "Mozilla/5.0" })
  })

  it("reports one redacted JSON line and never throws", () => {
    const lines: string[] = []
    vi.spyOn(console, "error").mockImplementation((line: string) => void lines.push(line))
    report({ event: "mail_failed", to: "owner@shop.example", nested: { ip: "10.0.0.1" } })
    const sent = JSON.parse(lines[0]!)
    expect(sent).toMatchObject({
      level: "error",
      event: "mail_failed",
      to: "[email]",
      nested: { ip: "[ip]" },
    })
    const loop: Record<string, unknown> = {}
    loop.self = loop
    expect(() => report({ event: "loop", loop })).not.toThrow()
  })
})

describe("a caught error in a report", () => {
  it("leaves only its name, code and kind, never its message", async () => {
    const lines: string[] = []
    const spy = vi
      .spyOn(console, "error")
      .mockImplementation((line: string) => void lines.push(line))
    const pgError = Object.assign(
      new Error("Postal code 9000 is not in Gent, latitude 51.05, longitude 3.72"),
      {
        code: "P0001",
      },
    )
    report({ event: "owner_proposal_not_saved", error: pgError })
    report({ event: "search_failed", error: new Error("Search failed: Query read timeout") })
    report({
      event: "scope_counts_failed",
      error: new Error("Scope counts failed: timeout exceeded when trying to connect"),
    })
    report({
      event: "search_failed",
      error: new Error("Search failed: Connection terminated due to connection timeout"),
    })
    spy.mockRestore()
    expect(JSON.parse(lines[0]!)).toMatchObject({
      event: "owner_proposal_not_saved",
      errorName: "Error",
      errorCode: "P0001",
      errorKind: "other",
    })
    expect(lines[0]).not.toMatch(/9000|Gent|51\.05|3\.72/)
    // Owner 2026-11-19 section 12: which timeout it was, a connection not opened in time or a statement cut off.
    expect(JSON.parse(lines[1]!)).toMatchObject({
      errorKind: "timeout",
      timeoutStage: "statement",
      errorCode: null,
    })
    expect(JSON.parse(lines[2]!)).toMatchObject({ errorKind: "timeout", timeoutStage: "pool" })
    expect(JSON.parse(lines[3]!)).toMatchObject({ errorKind: "timeout", timeoutStage: "connect" })
  })
})
