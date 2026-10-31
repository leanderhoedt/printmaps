import { describe, expect, it } from "vitest"

import { demoModeProblem } from "../../lib/demo-mode"

// Ticket 06 (FR-050): next.config.ts refuses to build or start in demo mode unless the site and the database are local.
const local = {
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
}

describe("demo-mode guard", () => {
  it("allows demo mode only with a local site and database", () => {
    expect(demoModeProblem({ ...local, DEMO_MODE: "true" })).toBeNull()
    expect(
      demoModeProblem({ ...local, NEXT_PUBLIC_SITE_URL: "http://[::1]:3000", DEMO_MODE: "true" }),
    ).toBeNull()
  })

  it("refuses demo mode for a public site or a hosted database, with a clear message", () => {
    expect(
      demoModeProblem({
        ...local,
        NEXT_PUBLIC_SITE_URL: "https://atlas.example",
        DEMO_MODE: "true",
      }),
    ).toMatch(
      /^DEMO_MODE=true builds and runs only with a local site and database, but NEXT_PUBLIC_SITE_URL is not local/,
    )
    expect(
      demoModeProblem({
        NEXT_PUBLIC_SITE_URL: undefined,
        NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
        DEMO_MODE: "true",
      }),
    ).toMatch(/NEXT_PUBLIC_SITE_URL and NEXT_PUBLIC_SUPABASE_URL are not local/)
  })

  it("has nothing to say outside demo mode", () => {
    for (const DEMO_MODE of [undefined, "", "false", "TRUE"])
      expect(
        demoModeProblem({ NEXT_PUBLIC_SITE_URL: "https://atlas.example", DEMO_MODE }),
      ).toBeNull()
  })
})
