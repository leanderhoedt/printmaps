import { createRequire } from "node:module"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { SignInNotice } from "../../components/auth/sign-in-notice"
import { safeNext } from "../../lib/auth/redirect"
import { mailTransport } from "../../lib/mail/transport"
import { contourPath } from "../../lib/brand/contour"
import { messages } from "../../lib/messages"

// Ticket 07: the truthful send-failed state (COPY §8), the redirect guard after sign-in, no fake success without a
// configured transport (DP-29), and the contour field. Mail templates: mail-templates.test.ts.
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
    for (const ok of ["/login", "/shops/demo-print-house-01?x=1#top", "/shops/a/claim/evidence"])
      expect(safeNext(ok)).toBe(ok)
    expect(safeNext("/shops/a/../b/claim")).toBe("/shops/b/claim") // resolved once, here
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
      "/.//evil.example", // dot segments that resolve to //evil.example (ticket 33 review)
      "/..//evil.example",
      "/a/../..//evil.example",
    ])
      expect(safeNext(bad), String(bad)).toBe("/login")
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
