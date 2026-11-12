import { describe, expect, it } from "vitest"

import { countLine } from "../../lib/landing-count"

// Ticket 23 (FR-003, COPY §3): the landing's count line, from published listings only.
describe("countLine", () => {
  it("says the atlas is being built when nothing is published", () => {
    expect(countLine({ total: 0, demo: false, lastUpdated: null })).toBe(
      "Building the atlas, one shop at a time.",
    )
  })
  it("counts, dates and labels demo data", () => {
    expect(countLine({ total: 17, demo: true, lastUpdated: "2026-10-12" })).toBe(
      "17 print shops mapped in Belgium · demo data · last updated 12 Oct 2026",
    )
    expect(countLine({ total: 1, demo: false, lastUpdated: "2026-10-12" })).toBe(
      "1 print shop mapped in Belgium · last updated 12 Oct 2026",
    )
  })
  it("leaves the date out rather than invent one", () => {
    expect(countLine({ total: 3, demo: false, lastUpdated: null })).toBe(
      "3 print shops mapped in Belgium",
    )
  })
})
