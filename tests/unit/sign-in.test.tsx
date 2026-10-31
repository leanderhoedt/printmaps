import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { SignInNotice } from "../../components/auth/sign-in-notice"
import { safeNext } from "../../lib/auth/redirect"
import { signInLinkMail, transactional } from "../../lib/mail/templates"
import { mailTransport } from "../../lib/mail/transport"
import { createRequire } from "node:module"

import { contourPath } from "../../lib/brand/contour"
import { messages } from "../../lib/messages"

// Ticket 07: the truthful send-failed state (COPY §8), the redirect guard after sign-in, the transactional mail format
// (COPY §11 subject, COPY §9 footer), and no fake success without a configured transport (DP-29).
describe("sign-in", () => {
  it("shows the COPY send-failed and rate-limit states as alerts, and nothing for idle or sent", () => {
    const failed = renderToStaticMarkup(
      <SignInNotice state={{ status: "send_failed", email: "a@b.be" }} />,
    )
    expect(failed).toContain('role="alert"')
    expect(failed).toContain("We couldn&#x27;t send the email.") // COPY §8, HTML-escaped
    expect(failed).toContain("Nothing was sent. Try again in a minute.")
    const limited = (minutes: number) =>
      renderToStaticMarkup(
        <SignInNotice state={{ status: "rate_limited", email: "a@b.be", minutes }} />,
      )
    expect(limited(42)).toContain("Too many sign-in requests.")
    expect(limited(42)).toContain("Nothing was sent. Try again in 42 minutes.")
    expect(limited(1)).toContain("Try again in 1 minute.")
    expect(renderToStaticMarkup(<SignInNotice state={{ status: "idle" }} linkInvalid />)).toContain(
      messages.auth.linkInvalid,
    )
    expect(renderToStaticMarkup(<SignInNotice state={{ status: "sent", email: "a@b.be" }} />)).toBe(
      "",
    )
  })

  it("continues only to same-site paths after sign-in", () => {
    for (const ok of ["/login", "/shops/demo-print-house-01?x=1#top"]) expect(safeNext(ok)).toBe(ok)
    for (const bad of [
      null,
      "",
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "javascript:alert(1)",
      "login",
    ])
      expect(safeNext(bad), String(bad)).toBe("/login")
  })

  it("gives every transactional mail its subject and the COPY §9 footer", () => {
    const mail = signInLinkMail(
      "owner@shop.example",
      "http://localhost:3000/auth/callback?token_hash=x&type=magiclink",
    )
    expect(mail.subject).toBe("Your Print Shop Atlas sign-in link") // COPY §11
    expect(mail.text).toContain("http://localhost:3000/auth/callback?token_hash=x&type=magiclink")
    for (const text of [mail.text, transactional("a@b.be", "Subject", "Body").text])
      expect(
        text
          .trimEnd()
          .endsWith(
            "Print Shop Atlas is a free resource, a project by PREPTA. You're receiving this because of your listing request.",
          ),
      ).toBe(true)
  })

  it("fails truthfully when no transport is configured", async () => {
    expect(await mailTransport({}).send({ to: "a@b.be", subject: "s", text: "t" })).toEqual({
      ok: false,
      reason: "no mail transport is configured (DP-29)",
    })
  })
  it("draws the same contour field as the approved signatures.js (DESIGN-TOKENS §5)", () => {
    const require = createRequire(import.meta.url)
    require("../../docs/brand/system/signatures.js")
    const { psaSignatures } = globalThis as unknown as {
      psaSignatures: { contour: (slug: string) => string }
    }
    for (const slug of ["inbox", "ghent", "liege"])
      expect(contourPath(slug)).toBe(/ d="([^"]+)"/.exec(psaSignatures.contour(slug))![1])
  })
})
