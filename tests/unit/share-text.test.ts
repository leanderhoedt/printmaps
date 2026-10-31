import { describe, expect, it } from "vitest"

import { sharePayload } from "../../lib/shops/share"

// Ticket 24 (FR-018, COPY §7, docs/04): the text-only share card holds real fields only: name, place, the work whose
// provision is reported, said as reported, and the canonical URL. Never contact data, never "Not confirmed" work, never
// PREPTA.
const cap = (label: string, provision: "in_house" | "outsourced" | "unknown") => ({
  label,
  provision,
})

describe("sharePayload", () => {
  it("names the shop, its place and the reported in-house and outsourced work, then the link", () => {
    expect(
      sharePayload(
        { name: "Demo Print House 01", place: "Ghent" },
        [
          cap("Offset (sheetfed)", "in_house"),
          cap("Foil", "outsourced"),
          cap("Die cutting", "unknown"),
        ],
        "https://atlas.example/shops/demo-print-house-01",
      ),
    ).toEqual({
      title: "Demo Print House 01: Ghent · Print Shop Atlas",
      text: "Demo Print House 01, Ghent. Reported in-house: Offset (sheetfed). Reported outsourced: Foil.",
      url: "https://atlas.example/shops/demo-print-house-01",
    })
  })

  it("leaves the work out when no provision is reported", () => {
    expect(
      sharePayload(
        { name: "Demo Offset Works 03", place: "Ghent" },
        [cap("Digital", "unknown")],
        "https://atlas.example/shops/demo-offset-works-03",
      ).text,
    ).toBe("Demo Offset Works 03, Ghent.")
  })
})
