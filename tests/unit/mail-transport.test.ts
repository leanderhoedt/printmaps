import { afterEach, describe, expect, it, vi } from "vitest"

import { mailTransport, smtpOptions } from "../../lib/mail/transport"

// Ticket 66 (owner 2026-11-18: "the missing application-side transactional SMTP transport"): TLS is required except to
// a local sink, a failed send is reported to monitoring without the address, and nothing is sent without settings.
afterEach(() => vi.restoreAllMocks())

describe("SMTP settings", () => {
  it("requires TLS to any provider: implicit on 465, STARTTLS otherwise; plain only to a local sink", () => {
    const base = { from: "atlas@example.org", port: 587 }
    expect(smtpOptions({ ...base, host: "smtp.example.org" })).toMatchObject({
      secure: false,
      requireTLS: true,
      ignoreTLS: false,
      tls: { minVersion: "TLSv1.2" },
    })
    expect(smtpOptions({ ...base, host: "smtp.example.org", port: 465 })).toMatchObject({
      secure: true,
      requireTLS: false,
    })
    expect(smtpOptions({ ...base, host: "127.0.0.1", port: 55125 })).toMatchObject({
      secure: false,
      requireTLS: false,
      ignoreTLS: true,
    })
    expect(
      smtpOptions({ ...base, host: "smtp.example.org", user: "u", password: "p" }).auth,
    ).toEqual({
      user: "u",
      pass: "p",
    })
    expect(smtpOptions({ ...base, host: "smtp.example.org" }).auth).toBeUndefined()
  })

  it("reports a real send failure with its code, never the address", async () => {
    const lines: string[] = []
    vi.spyOn(console, "error").mockImplementation((line: string) => void lines.push(line))
    const env = { SMTP_HOST: "127.0.0.1", SMTP_PORT: "9", MAIL_FROM: "atlas@localhost" }
    const result = await mailTransport(env).send({
      to: "someone@example.be",
      subject: "s",
      text: "t",
    })
    expect(result.ok).toBe(false)
    expect(JSON.parse(lines[0]!)).toMatchObject({ event: "mail_failed" })
    expect(JSON.parse(lines[0]!).reason).toMatch(/^SMTP E[A-Z]+/)
    expect(lines.join("")).not.toContain("someone")
  })

  it("sends nothing without SMTP_HOST and MAIL_FROM, and reports the failure without the address", async () => {
    const lines: string[] = []
    vi.spyOn(console, "error").mockImplementation((line: string) => void lines.push(line))
    expect(
      await mailTransport({}).send({ to: "someone@example.be", subject: "s", text: "t" }),
    ).toEqual({
      ok: false,
      reason: "no mail transport is configured (DP-29)",
    })
    expect(lines).toHaveLength(1)
    expect(JSON.parse(lines[0]!)).toMatchObject({ event: "mail_failed", level: "error" })
    expect(lines[0]).not.toContain("someone@example.be")
  })
})
