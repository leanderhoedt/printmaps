import { describe, expect, it } from "vitest"

import { demoModeProblem } from "../../lib/demo-mode"

// Ticket 06 (FR-050): next.config.ts refuses to build or start in demo mode unless the site and the database are local.
const local = {
  NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
  DATABASE_URL_PUBLIC: "postgres://atlas_public:x@127.0.0.1:55432/atlas",
  DATABASE_URL_APP: "postgres://atlas_app:x@localhost:55432/atlas",
  DATABASE_URL_AUTH: "postgres://atlas_auth:x@localhost:55432/atlas",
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
        ...local,
        NEXT_PUBLIC_SITE_URL: undefined,
        DATABASE_URL_APP: "postgres://atlas_app:x@ep-cool-name.eu-central-1.aws.neon.tech/atlas",
        DEMO_MODE: "true",
      }),
    ).toMatch(/NEXT_PUBLIC_SITE_URL and DATABASE_URL_APP are not local/)
    expect(
      demoModeProblem({
        ...local,
        DATABASE_URL_AUTH: "postgres://atlas_auth:x@ep-cool-name.eu-central-1.aws.neon.tech/atlas",
        DEMO_MODE: "true",
      }),
    ).toMatch(/DATABASE_URL_AUTH is not local/)
  })

  it("has nothing to say outside demo mode", () => {
    for (const DEMO_MODE of [undefined, "", "false", "TRUE"])
      expect(
        demoModeProblem({ NEXT_PUBLIC_SITE_URL: "https://atlas.example", DEMO_MODE }),
      ).toBeNull()
  })
})
