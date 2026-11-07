import { afterAll, describe, expect, it } from "vitest"

import { capabilityCounts } from "../../lib/capabilities"
import { endPools } from "../../lib/db/pool"
import { searchShops } from "../../lib/discovery/search"

// Ticket 41 (FR-039, spec §6): a capability page's cards lead with that capability, with its provision, so a shop
// listed for it never hides how it does the work; and only a known provision (in-house or outsourced) counts towards
// the 3 shops a page needs for search engines. Fixtures: D01's die-cutting is "Not confirmed"; Digital is in-house at
// D01, D07 and D09 and unknown at D10.
afterAll(() => endPools())
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`

describe("capability pages", () => {
  it("a card found by a capability leads with it, however late the taxonomy sorts it", async () => {
    const { shops } = await searchShops({
      radiusKm: null,
      sort: "relevance",
      pageSize: 50,
      terms: { finishing: ["die_cutting"] },
    })
    const d01 = shops.find((s) => s.id === D(1))!
    expect(d01.capabilities[0]).toMatchObject({ id: "die_cutting", provision: "unknown" })
    // Without the filter, the same card keeps the taxonomy's order and die-cutting is not among its three.
    const plain = await searchShops({ radiusKm: null, sort: "relevance", pageSize: 50 })
    expect(plain.shops.find((s) => s.id === D(1))!.capabilities.map((c) => c.id)).not.toContain(
      "die_cutting",
    )
  })

  it("counts the shops that list a capability with a known provision only", async () => {
    const counts = await capabilityCounts()
    const known = (id: string) => counts.find((c) => c.id === id)?.known
    expect(known("digital")).toBe(3) // D10's unknown Digital is listed but not counted
    expect(known("die_cutting")).toBe(0)
    expect(known("risograph")).toBeUndefined() // inactive: no page
    expect(counts.every((c) => c.kind === "process" || c.kind === "finishing")).toBe(true)
  })
})
