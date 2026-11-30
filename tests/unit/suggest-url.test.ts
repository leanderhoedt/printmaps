import { describe, expect, it } from "vitest"

import { suggestUrl } from "../../lib/discovery/suggest-url"

// Geo-expansion ticket 03 (ADR-0012 §6): the search box sends the page's searched place and map view with its text, so
// the server reads a bare postal code in the search's country.
describe("the suggestion request", () => {
  it("carries the text, and the page's place and view when it has them", () => {
    expect(suggestUrl("1000", "")).toBe("/api/search/suggest?q=1000")
    expect(suggestUrl("1000", "?bbox=4.2,50.7,4.5,50.9&view=list")).toBe(
      "/api/search/suggest?q=1000&bbox=4.2%2C50.7%2C4.5%2C50.9",
    )
    expect(suggestUrl("Gen t", "?place=ghent&q=riso")).toBe(
      "/api/search/suggest?q=Gen+t&place=ghent",
    )
  })
})
