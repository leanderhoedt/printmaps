import { describe, expect, it } from "vitest"

import { nameFit } from "../../lib/og/image"

// Ticket 29 (ADR-0009): a shop's name on its link preview takes at most two lines, its size stepping down with its
// length, so the capabilities and the maker credit below always fit the card.
describe("nameFit", () => {
  it("keeps a short name large, on one line", () => {
    expect(nameFit("Demo Print House 01")).toEqual({ size: 52, lines: 1 })
  })

  it("steps down for longer names and never asks for more than two lines", () => {
    const sizes = [
      "Demo Brussels Print 13",
      "Drukkerij Van den Bossche & Zonen Grafische Diensten",
      "x".repeat(200),
    ].map(nameFit)
    expect(sizes.map((s) => s.size)).toEqual([44, 38, 38])
    expect(sizes.every((s) => s.lines <= 2)).toBe(true)
  })
})
