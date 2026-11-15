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
