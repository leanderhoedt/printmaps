import { describe, expect, it } from "vitest"

import { contactEmailProblem } from "../../lib/contact"

// Ticket 60 (FR-002; TEST-SEAMS S8 build guard): next.config.ts refuses to build for any deployment (a site that is not
// local) without the team's contact address. A local build, the labelled demo included, may go without one.
const site = { NEXT_PUBLIC_SITE_URL: "https://atlas.example" }
describe("contact address guard", () => {
  it("fails a deployment build without a contact address, or with one that is not an address", () => {
    for (const CONTACT_EMAIL of [
      undefined,
      "",
      "  ",
      "team",
      "team@",
      "@example.com",
      "a b@example.com",
    ])
      expect(
        contactEmailProblem({ DEMO_MODE: "false", CONTACT_EMAIL }),
        String(CONTACT_EMAIL),
      ).toMatch(/CONTACT_EMAIL/)
    expect(contactEmailProblem({})).toMatch(/FR-002/) // no site URL: treated as a deployment
  })

  it("passes with an address, and lets a local build go without one", () => {
    expect(
      contactEmailProblem({ ...site, CONTACT_EMAIL: "team@print-shop-atlas.example" }),
    ).toBeNull()
    expect(contactEmailProblem({ DEMO_MODE: "true" })).toBeNull()
    expect(contactEmailProblem({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })).toBeNull()
  })
})
