import { describe, expect, it } from "vitest"

import { groupMarkers } from "../../lib/map/clusters"

// Ticket 11 (owner 2026-11-07: clustering where appropriate; COMPONENT-STATES §3): markers that would overlap on screen
// merge into one cluster led by the highest-ranked shop.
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
