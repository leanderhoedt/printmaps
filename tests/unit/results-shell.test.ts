import { describe, expect, it } from "vitest"

import { readFileSync } from "node:fs"

import { bandShare, sheetSnaps, STRIP } from "../../components/discovery/results-shell"

// Ticket 28 (COMPONENT-STATES §3a): the sheet's snaps on phones. At half the map band is at least 45% of a screen 812px
// or taller and 40% of one 700px or shorter; half shows the first card whole where that leaves the band its share, and
// peek the count and the first card's top edge.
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
      for (const [top, bottom] of [
        [90, 180],
        [90, 300],
        [200, 460], // a tall head: the sort row, a scope note
      ] as const) {
        const { half } = sheetSnaps(stage, screen, { top, bottom })
        const share = screen >= 812 ? 0.45 : 0.4
        expect((stage - half) / screen, `${screen}px, card to ${bottom}`).toBeGreaterThanOrEqual(
          share,
        )
      }
  })

  it("an empty view (a short first item) still has a half above peek", () => {
    const { peek, half } = sheetSnaps(656, 844, { top: 110, bottom: 140 })
    expect(half - peek).toBeGreaterThanOrEqual(64)
  })

  it("shows the first card whole at half when the band allows it, and its top edge at peek", () => {
    const card = { top: 120, bottom: 260 }
    expect(sheetSnaps(656, 844, card)).toMatchObject({ peek: 144, half: 268 }) // the card's bottom, 8px clear
    // A tall card: half stops where the band keeps 45% of the screen.
    expect(sheetSnaps(656, 844, { ...card, bottom: 500 }).half).toBeLessThanOrEqual(
      656 - 0.45 * 844,
    )
  })

  it("orders peek, half and near-full, near-full leaving a strip of map for the switch row", () => {
    for (const [screen, stage] of phones) {
      const { peek, half, full } = sheetSnaps(stage, screen, { top: 90, bottom: 300 })
      expect(peek).toBeLessThanOrEqual(half)
      expect(half).toBeLessThanOrEqual(full)
      expect(stage - full).toBeGreaterThanOrEqual(88)
    }
  })
})

// Ticket 101: the server's layout puts the half sheet's top edge where the page will, so the CSS band is the same
// share of the screen, switching at the same height.
describe("the map band in app/globals.css", () => {
  it("is bandShare's, below and from 812px tall", () => {
    const css = readFileSync("app/globals.css", "utf8")
    const [below, from] = [...css.matchAll(/--map-band: ([\d.]+)dvh/g)].map((m) => Number(m[1]))
    expect([below, from]).toEqual([bandShare(811) * 100, bandShare(812) * 100])
    expect(css).toMatch(/@media \(min-height: 812px\) \{\s*\.results-shell \{\s*--map-band: /)
    // A link that names the list starts near-full: the strip of map sheetSnaps leaves.
    expect(css).toContain(`--sheet-start: calc(100% - ${STRIP}px)`)
  })
})
