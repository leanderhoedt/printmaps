import { describe, expect, it } from "vitest"

import { exploreRobots, SITE_ROBOTS } from "../../lib/seo"

// Ticket 30 (FR-042): only the plain /explore is for search engines; any other search is noindex, and never looser
// than the site's own rule (noindex, nofollow until the release gate).
describe("exploreRobots", () => {
  it("leaves the plain /explore to the site's rule", () => {
    expect(exploreRobots("/explore")).toBeUndefined()
  })

  it("marks any other search noindex, following links only as the site does", () => {
    for (const canonical of [
      "/explore?place=ghent",
      "/explore?process=digital",
      "/explore?bbox=3.7%2C51%2C3.8%2C51.1",
    ])
      expect(exploreRobots(canonical)).toEqual({ index: false, follow: SITE_ROBOTS.follow })
  })
})
