import { describe, expect, it } from "vitest"

import { claimSignal, evidenceLog, reviewSignal } from "../../lib/shops/signals"

// Ticket 09 (FR-015, spec §6, COPY §6): the two profile signals are facts computed from data, never merged, never a
// badge, a percentage or stars.
const cap = (
  evidenceLevel: "editor_verified" | "owner_declared" | "imported",
  confirmedAt: string,
  label = "x",
) => ({
  id: `${evidenceLevel}-${confirmedAt}-${label}`,
  label,
  provision: "in_house" as const,
  kind: "process" as const,
  evidenceLevel,
  confirmedAt,
  sourceName: evidenceLevel === "imported" ? "Demo fixture" : null,
})

describe("profile signals", () => {
  it("counts editor-checked capabilities of all listed, with the latest editor check", () => {
    expect(
      reviewSignal([
        cap("editor_verified", "2026-09-03", "Offset"),
        cap("owner_declared", "2026-10-12"),
        cap("editor_verified", "2026-07-01", "Foil"),
        cap("imported", "2026-08-01"),
      ]),
    ).toEqual({ reviewed: 2, listed: 4, latest: "2026-09-03", checked: ["Offset", "Foil"] })
  })

  it("says no capability was reviewed rather than inventing a date", () => {
    expect(reviewSignal([cap("owner_declared", "2026-10-12")])).toEqual({
      reviewed: 0,
      listed: 1,
      latest: null,
      checked: [],
    })
    expect(reviewSignal([])).toEqual({ reviewed: 0, listed: 0, latest: null, checked: [] })
  })

  it("shows the owner claim only when an editor approved it, with its date", () => {
    expect(claimSignal({ claimStatus: "approved", claimedAt: "2026-08-14" })).toEqual({
      since: "2026-08-14",
    })
    expect(claimSignal({ claimStatus: "unclaimed", claimedAt: null })).toBeNull()
    expect(claimSignal({ claimStatus: "approved", claimedAt: null })).toBeNull() // no date, no claim shown
  })

  it("logs each evidence date, newest first, grouped by date, kind and source, with the approved claim", () => {
    const owner = { claimStatus: "approved" as const, claimedAt: "2026-08-14" }
    expect(
      evidenceLog({
        ...owner,
        capabilities: [
          cap("editor_verified", "2026-09-03", "Offset (sheetfed)"),
          cap("owner_declared", "2026-10-12", "Digital"),
          cap("owner_declared", "2026-10-12", "Binding"),
          cap("imported", "2026-08-01", "Die cutting"),
          { ...cap("imported", "2026-08-01", "Foil"), sourceName: "Other source" },
        ],
        clientTypes: [],
      }),
    ).toEqual([
      { date: "2026-10-12", kind: "Owner reported", body: "Digital, Binding." },
      { date: "2026-09-03", kind: "Editor checked", body: "Offset (sheetfed)." },
      { date: "2026-08-14", kind: "Claim approved", body: "An editor approved the owner's claim." },
      { date: "2026-08-01", kind: "Imported from Demo fixture", body: "Die cutting." },
      { date: "2026-08-01", kind: "Imported from Other source", body: "Foil." },
    ])
    // No claim without approval and a date; no capabilities, no entries.
    expect(
      evidenceLog({ claimStatus: "unclaimed", claimedAt: null, capabilities: [], clientTypes: [] }),
    ).toEqual([])
  })

  it("logs a client type's evidence too, beside the capabilities of its date and source (ticket 62)", () => {
    const trade = {
      ...cap("owner_declared", "2026-10-10", "Serves the trade"),
      kind: "client_type",
    }
    expect(
      evidenceLog({
        claimStatus: "unclaimed",
        claimedAt: null,
        capabilities: [cap("owner_declared", "2026-10-10", "Digital")],
        clientTypes: [trade],
      }),
    ).toEqual([{ date: "2026-10-10", kind: "Owner reported", body: "Digital, Serves the trade." }])
  })
})
