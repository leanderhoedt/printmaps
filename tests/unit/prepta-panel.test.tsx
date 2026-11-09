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

  it("ships its claim as a text the owner has to approve", () => {
    const claim = parseApprovedText(readFileSync("content/prepta/owner-panel.md", "utf8"))
    expect(claim.text).toMatch(/^Preparing files for print\?/)
  })
})
