import { describe, expect, it } from "vitest"

import { contactEmailProblem } from "../../lib/contact"

// Ticket 60 (FR-002; TEST-SEAMS S8 build guard): next.config.ts refuses to build for any deployment without the team's
// contact address. Only the labelled local demo, which itself refuses a non-local site or database, builds without one.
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
    expect(contactEmailProblem({ CONTACT_EMAIL: undefined })).toMatch(/FR-002/) // no demo switch: a deployment
  })

  it("passes with an address, and lets the labelled local demo build without one", () => {
    expect(contactEmailProblem({ CONTACT_EMAIL: "team@print-shop-atlas.example" })).toBeNull()
    expect(contactEmailProblem({ DEMO_MODE: "true" })).toBeNull()
  })
})
