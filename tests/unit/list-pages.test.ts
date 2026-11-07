import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
const { listIndexable, MIN_LISTED } = await import("../../lib/seo")
const { approvedIds, capabilityIndexable, definitionApproved } =
  await import("../../lib/capabilities")

// Tickets 40 and 41 (FR-039, ADR-0004): a list page is for search engines only with its copy approved and at least
// 3 published shops; a capability's approval is what content/taxonomy records, with a name and a date.
describe("list pages", () => {
  it("need approved copy and 3 shops or more", () => {
    expect(MIN_LISTED).toBe(3)
    expect(listIndexable(true, 3)).toBe(true)
    expect(listIndexable(true, 2)).toBe(false)
    expect(listIndexable(false, 50)).toBe(false)
  })

  it("index a capability with an approved definition and 3 shops of known provision", () => {
    const counts = [
      { id: "digital", known: 3 },
      { id: "foil", known: 2 },
    ]
    expect(capabilityIndexable(true, "digital", counts)).toBe(true)
    expect(capabilityIndexable(false, "digital", counts)).toBe(false)
    expect(capabilityIndexable(true, "foil", counts)).toBe(false)
    expect(capabilityIndexable(true, "binding", counts)).toBe(false) // no count: no shop
  })

  it("read approval as a name and a date on a term", () => {
    const file = `
- id: digital
  approved: { by: Owner, date: "2026-11-07" }
- id: offset_sheetfed
  approved: { by: Owner }
- id: foil
  approved: null
- id: 7
  approved: { by: Owner, date: "2026-11-07" }
- binding
`
    expect([...approvedIds(file)]).toEqual(["digital"])
    expect(approvedIds("id: digital\napproved: { by: Owner, date: x }").size).toBe(0) // not a list
    expect(approvedIds("").size).toBe(0)
  })

  it("approve nothing for a term content/taxonomy does not have", async () => {
    expect(await definitionApproved("no-such-term", "finishing")).toBe(false)
    expect(await definitionApproved("no-such-term", "process")).toBe(false)
  })
})
