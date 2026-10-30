import { describe, expect, it } from "vitest"

import { safeExternalUrl } from "../../lib/external-link"

// FR-013: website actions open validated external destinations only (docs/03: validated scheme, docs/05 threat model).
describe("safeExternalUrl", () => {
  it("accepts public http and https websites", () => {
    expect(safeExternalUrl("https://demo-print-house-01.example")).toBe(
      "https://demo-print-house-01.example/",
    )
    expect(safeExternalUrl("http://demo.example/work?lang=en")).toBe(
      "http://demo.example/work?lang=en",
    )
  })

  it("refuses anything that is not a plain http(s) website", () => {
    for (const raw of [
      "javascript:alert(1)",
      "data:text/html,hi",
      "/relative",
      "mailto:a@demo.example",
      "https://user:pw@demo.example",
      "",
      null,
    ]) {
      expect(safeExternalUrl(raw)).toBeNull()
    }
  })
})
