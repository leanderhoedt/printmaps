import { readFileSync } from "node:fs"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { PreptaPanel } from "../../components/owner/prepta-panel"
import { preptaPanel } from "../../lib/prepta"

vi.mock("server-only", () => ({}))
const { parseApprovedText } = await import("../../lib/approved-text")

// Ticket 56 (FR-031, FR-033, COPY §9; TEST-SEAMS S8): the owner panel's config gate, its link and what it renders.
// `https://prepta.example` is the test-only URL; the approved claim here is a test fixture, not the owner's approval.
const approved = { text: "Preparing files for print? A test claim.", approved: true }
const unapproved = { ...approved, approved: false }

describe("the PREPTA owner panel", () => {
  it("is absent without the variable, without approved content, or with an unsafe URL", () => {
    expect(preptaPanel(undefined, approved)).toBeNull()
    expect(preptaPanel("", approved)).toBeNull()
    expect(preptaPanel("http://prepta.example", approved)).toBeNull()
    expect(preptaPanel("javascript:alert(1)", approved)).toBeNull()
    expect(preptaPanel("https://prepta.example", unapproved)).toBeNull()
    expect(preptaPanel("https://prepta.example", null)).toBeNull()
  })

  it("links with only the documented parameters, never an identifier (FR-033)", () => {
    const panel = preptaPanel("https://prepta.example/preflight?user=1&shop=d01#top", approved)!
    const url = new URL(panel.href)
    expect(url.origin + url.pathname + url.hash).toBe("https://prepta.example/preflight")
    expect(Object.fromEntries(url.searchParams)).toEqual({
      utm_source: "print-shop-atlas",
      utm_medium: "referral",
      utm_campaign: "owner-panel",
    })
  })

  it("shows the approved claim under 'Provided by PREPTA', with a link that sends no referrer", () => {
    const html = renderToStaticMarkup(
      <PreptaPanel resource={preptaPanel("https://prepta.example", approved)!} />,
    )
    expect(html).toContain("Provided by PREPTA")
    expect(html).toContain(approved.text)
    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).toMatch(/referrerpolicy="no-referrer"/i)
    expect(html).toContain("data-prepta")
    expect(html).toContain("opens in a new tab")
  })

  it("ships its claim as a text the owner has to approve, pointing at PREPTA's free checker (D-055)", () => {
    const claim = parseApprovedText(readFileSync("content/prepta/owner-panel.md", "utf8"))
    expect(claim.approved).toBe(false)
    expect(claim.path).toBe("/tools/print-file-checker")
    expect(claim.text).toContain("free file checker")
    expect(claim.text).toContain("part of full PREPTA, on its paid plans")
    expect(claim.text).toContain(
      "Optional, and never needed to claim, edit or publish your listing.",
    )
    for (const word of [
      "independent",
      "sponsored",
      "partner",
      "verified",
      "guarantee",
      "corrected",
    ])
      expect(claim.text.toLowerCase(), word).not.toContain(word)
  })

  it("links to the claim's page on the configured PREPTA origin only, with the documented parameters", () => {
    const panel = preptaPanel("https://prepta.example/?x=1", {
      ...approved,
      path: "/tools/print-file-checker",
    })!
    const url = new URL(panel.href)
    expect(url.origin + url.pathname).toBe("https://prepta.example/tools/print-file-checker")
    expect([...url.searchParams.keys()]).toEqual(["utm_source", "utm_medium", "utm_campaign"])
    for (const path of [
      "//evil.example/x",
      "https://evil.example",
      "/tools/x?y=1",
      "/Tools",
      "//x",
      "/../x",
      "/tools//x",
      "/",
    ])
      expect(
        () => parseApprovedText(`---\napproved_by:\napproved_on:\npath: ${path}\n---\nText.\n`),
        path,
      ).toThrow()
  })
})
