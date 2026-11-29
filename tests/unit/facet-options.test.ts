import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }))
vi.mock("@/lib/db/pool", () => ({ publicDb: () => ({}) }))
const { facetOptionsOf, regionSlug } = await import("../../lib/discovery/facets")

// Ticket 13 (D-035, spec §3 "Offset group"): a group is one choice standing for its active terms, at its first term's
// place; an ungrouped term stands alone; a client type is never a chip: the client type `trade` offers the trade switch
// (ticket 62).
describe("facet options", () => {
  it("groups terms under their group, in the taxonomy's order", () => {
    const options = facetOptionsOf(
      [
        { id: "digital", kind: "process", label: "Digital", group_id: null },
        { id: "offset_sheetfed", kind: "process", label: "Offset (sheetfed)", group_id: "offset" },
        { id: "offset_web", kind: "process", label: "Offset (web)", group_id: "offset" },
        { id: "foil", kind: "finishing", label: "Foil", group_id: null },
        { id: "trade", kind: "client_type", label: "Serves the trade", group_id: null },
      ],
      [{ id: "offset", label: "Offset" }],
    )
    expect(options.process).toEqual([
      { id: "digital", label: "Digital", members: [{ id: "digital", label: "Digital" }] },
      {
        id: "offset",
        label: "Offset",
        members: [
          { id: "offset_sheetfed", label: "Offset (sheetfed)" },
          { id: "offset_web", label: "Offset (web)" },
        ],
      },
    ])
    expect(options.finishing).toEqual([
      { id: "foil", label: "Foil", members: [{ id: "foil", label: "Foil" }] },
    ])
    expect(options.product).toEqual([])
    expect(options.trade).toBe(true)
    expect(
      facetOptionsOf([{ id: "digital", kind: "process", label: "Digital", group_id: null }], []),
    ).not.toHaveProperty("trade")
  })

  it("gives search only the aliases a reviewer checked, one by one (Q6, D-062)", () => {
    const term = (reviewed_aliases: string[]) => ({
      id: "screen_print",
      kind: "process" as const,
      label: "Screen printing",
      group_id: null,
      reviewed_aliases,
    })
    expect(facetOptionsOf([term([])], []).process[0]!.members[0]).toEqual({
      id: "screen_print",
      label: "Screen printing",
    })
    expect(facetOptionsOf([term(["zeefdruk"])], []).process[0]!.members[0]!.aliases).toEqual([
      "zeefdruk",
    ])
  })

  it("makes link slugs of region names", () => {
    expect(regionSlug("Flemish Region")).toBe("flemish-region")
    expect(regionSlug("Brussels-Capital Region")).toBe("brussels-capital-region")
    expect(regionSlug("Région wallonne")).toBe("region-wallonne")
  })
})
