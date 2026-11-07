import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const { listIndexable, MIN_LISTED } = await import("../../lib/seo")
const { definitionApproved } = await import("../../lib/capabilities")

// Tickets 40 and 41 (FR-039, ADR-0004): a list page is for search engines only with its copy approved and at least
// 3 published shops; a capability's approval is what content/taxonomy records.
describe("list pages", () => {
  it("need approved copy and 3 shops or more", () => {
    expect(MIN_LISTED).toBe(3)
    expect(listIndexable(true, 3)).toBe(true)
    expect(listIndexable(true, 2)).toBe(false)
    expect(listIndexable(false, 50)).toBe(false)
  })

  it("read a capability's approval from content/taxonomy: Digital is still a draft (D-035)", async () => {
    expect(await definitionApproved("digital", "process")).toBe(false)
    expect(await definitionApproved("no-such-term", "finishing")).toBe(false)
  })
})
