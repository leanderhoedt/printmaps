import { describe, expect, it } from "vitest"

import { sheetSnaps } from "../../components/discovery/results-shell"

// Ticket 28 (COMPONENT-STATES §3a): the sheet's snaps on phones. At half the map band is at least 45% of a screen 812px
// or taller and 40% of one 700px or shorter; half shows the first card's title where that leaves the band its share.
describe("sheetSnaps", () => {
  const phones = [
    [568, 380],
    [560, 372],
    [780, 592],
    [812, 624],
    [844, 656],
    [932, 744],
  ] as const // screen height, shell height (the screen less the header and the search row)

  it("leaves the map band its share of the screen at half", () => {
    for (const [screen, stage] of phones)
      for (const title of [120, 200, 320]) {
        const { half } = sheetSnaps(stage, screen, title)
        const share = screen >= 812 ? 0.45 : 0.4
        expect((stage - half) / screen, `${screen}px, title at ${title}`).toBeGreaterThanOrEqual(
          share,
        )
      }
  })

  it("shows the first card's title at half when the band allows it, at most 236px", () => {
    expect(sheetSnaps(656, 844, 200).half).toBe(200)
    expect(sheetSnaps(656, 844, 300).half).toBe(236)
  })

  it("orders peek, half and near-full, near-full leaving a strip of map for the switch row", () => {
    for (const [screen, stage] of phones) {
      const { peek, half, full } = sheetSnaps(stage, screen, 200)
      expect(peek).toBeLessThanOrEqual(half)
      expect(half).toBeLessThanOrEqual(full)
      expect(stage - full).toBeGreaterThanOrEqual(88)
    }
  })
})
