import { describe, expect, it } from "vitest"

import { fan, groupMarkers } from "../../lib/map/clusters"

// Ticket 11 (owner 2026-11-07: clustering where appropriate; COMPONENT-STATES §3): markers that would overlap on screen
// merge into one cluster led by the highest-ranked shop; where zooming cannot separate them (one shared point, such as
// every city-level shop of a town at its reference point), they fan out around it instead.
const at = (id: string, x: number, y: number) => ({ id, x, y })

describe("groupMarkers", () => {
  it("keeps markers apart when they do not overlap, in rank order", () => {
    expect(groupMarkers([at("a", 0, 0), at("b", 100, 0)], 36)).toEqual([["a"], ["b"]])
  })

  it("joins a marker to any group with a member within the radius, so no two groups overlap", () => {
    // a–b and b–c are 30px apart, a–c 60px: all three would overlap pairwise in a chain, so they are one group.
    expect(groupMarkers([at("a", 0, 0), at("b", 30, 0), at("c", 60, 0)], 36)).toEqual([
      ["a", "b", "c"],
    ])
    expect(
      groupMarkers([at("a", 0, 0), at("b", 20, 0), at("c", 100, 0), at("d", 110, 20)], 36),
    ).toEqual([
      ["a", "b"],
      ["c", "d"],
    ])
  })

  it("keeps every group in rank order, led by its highest-ranked marker", () => {
    expect(groupMarkers([at("a", 100, 0), at("b", 0, 0), at("c", 90, 0)], 36)).toEqual([
      ["a", "c"],
      ["b"],
    ])
  })

  it("puts markers on one point in one group", () => {
    expect(groupMarkers([at("a", 5, 5), at("b", 5, 5), at("c", 5, 5)], 36)).toEqual([
      ["a", "b", "c"],
    ])
  })
})

describe("fan", () => {
  it("places each marker on a ring, the first straight above, at least the radius apart from its neighbours", () => {
    const offsets = fan(4, 40)
    expect(offsets).toHaveLength(4)
    expect(offsets[0]![0]).toBeCloseTo(0)
    expect(offsets[0]![1]).toBeLessThan(0)
    for (let i = 0; i < offsets.length; i++) {
      const [x1, y1] = offsets[i]!
      const [x2, y2] = offsets[(i + 1) % offsets.length]!
      expect(Math.hypot(x2 - x1, y2 - y1)).toBeGreaterThanOrEqual(40 - 1e-9)
    }
  })

  it("leaves a single marker where it is", () => {
    expect(fan(1, 40)).toEqual([[0, 0]])
  })
})
