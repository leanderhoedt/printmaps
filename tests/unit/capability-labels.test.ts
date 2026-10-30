import { describe, expect, it } from "vitest"

import { evidenceLabel, provisionLabel } from "../../lib/shops/capability-labels"

// Canonical wording: docs/01-PRODUCT-SPEC.md §6 (mirrored in docs/brand/COPY.md §6). Dates read `12 Oct 2026` in the UI.
describe("capability labels", () => {
  it("says who checked a capability and on which date", () => {
    const at = (evidenceLevel: "editor_verified" | "owner_declared", confirmedAt: string) =>
      evidenceLabel({ evidenceLevel, confirmedAt, sourceName: null })
    expect(at("editor_verified", "2026-09-03")).toBe("Editor checked · 03 Sep 2026")
    expect(at("owner_declared", "2026-10-12")).toBe("Owner reported · 12 Oct 2026")
    expect(
      evidenceLabel({
        evidenceLevel: "imported",
        confirmedAt: "2026-08-01",
        sourceName: "Demo fixtures",
      }),
    ).toBe("Imported from Demo fixtures · 01 Aug 2026")
  })

  it("never invents a source for imported evidence", () => {
    expect(() =>
      evidenceLabel({ evidenceLevel: "imported", confirmedAt: "2026-08-01", sourceName: null }),
    ).toThrow()
  })

  it("says where production happens, as reported", () => {
    expect(provisionLabel("in_house")).toBe("In-house")
    expect(provisionLabel("outsourced")).toBe("Outsourced")
    expect(provisionLabel("unknown")).toBe("Not confirmed")
  })
})
