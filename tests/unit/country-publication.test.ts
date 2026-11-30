import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { publicationTarget } from "../../scripts/countries"
import { publicationFailures, testPublicationExpected } from "../../scripts/data-guard"

// Geo-expansion ticket 01 (ADR-0012 §2, D-084 §2): `test` lets synthetic listings publish, so it is set only on a local
// database or on the non-production host the operator names (`--test-on <host>`, as `pnpm db:seed --fixtures-on`), and
// the data guard fails for it anywhere else. A hosted database holds no shop on synthetic data at all.
const LOCAL = "postgres://atlas_operator:x@127.0.0.1:55432/atlas"
const DEV =
  "postgresql://atlas_operator:x@ep-dev.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full"

describe("pnpm countries publication: where `test` may be set", () => {
  it("allows test on the local database, and closed or public anywhere", () => {
    expect(() => publicationTarget(LOCAL, "test", undefined)).not.toThrow()
    expect(() => publicationTarget(DEV, "public", undefined)).not.toThrow()
    expect(() => publicationTarget(DEV, "closed", undefined)).not.toThrow()
  })

  it("refuses test for a hosted database unless --test-on names its host, and --test-on for any other host", () => {
    expect(() => publicationTarget(DEV, "test", undefined)).toThrow(
      /pass --test-on ep-dev\.eu-central-1\.aws\.neon\.tech/,
    )
    expect(() => publicationTarget(DEV, "test", "ep-prod.eu-central-1.aws.neon.tech")).toThrow(
      /Refusing/,
    )
    expect(() => publicationTarget(DEV, "test", "ep-dev.eu-central-1.aws.neon.tech")).not.toThrow()
    expect(() => publicationTarget(LOCAL, "test", "ep-dev.eu-central-1.aws.neon.tech")).toThrow(
      /Refusing/,
    )
    // A host parameter would redirect the connection, so such a URL has no single host to confirm.
    expect(() =>
      publicationTarget(`${LOCAL}?host=ep-prod.eu-central-1.aws.neon.tech`, "test", "127.0.0.1"),
    ).toThrow(/Refusing/)
  })

  it("refuses --test-on with any other value, and an unknown value", () => {
    expect(() => publicationTarget(DEV, "public", "ep-dev.eu-central-1.aws.neon.tech")).toThrow(
      /--test-on/,
    )
    expect(() => publicationTarget(LOCAL, "open" as "public", undefined)).toThrow(
      /closed, test or public/,
    )
  })
})

describe("pnpm data:guard: publication and synthetic shops", () => {
  const found = {
    publication: ['country "BE" is set to test'],
    synthetic: ['shop "tap-x" (draft) on synthetic data'],
  }

  it("expects test only on a local database or the host named with --test-on", () => {
    expect(testPublicationExpected(LOCAL, undefined)).toBe(true)
    expect(testPublicationExpected(DEV, undefined)).toBe(false)
    expect(testPublicationExpected(DEV, "ep-other.eu-central-1.aws.neon.tech")).toBe(false)
    expect(testPublicationExpected(DEV, "ep-dev.eu-central-1.aws.neon.tech")).toBe(true)
  })

  it("fails for a test country and for synthetic shops anywhere but local and the named --test-on host", () => {
    const named = testPublicationExpected(DEV, "ep-dev.eu-central-1.aws.neon.tech")
    expect(publicationFailures(found, testPublicationExpected(LOCAL, undefined))).toEqual({
      publication: [],
      synthetic: [],
    })
    // A named non-production database may use `test` for what it is for: its synthetic shops are expected there.
    expect(publicationFailures(found, named)).toEqual({ publication: [], synthetic: [] })
    // Production is never named: both fail, the staging test places' host (--staging-test-on) included.
    expect(publicationFailures(found, testPublicationExpected(DEV, undefined))).toEqual(found)
  })
})

describe("migrations never set a country's publication", () => {
  // Whatever the statement: an update (qualified or not), an insert naming the column, an upsert that sets it.
  const sets = [
    /update\s+(?:only\s+)?(?:public\.)?countries\b[^;]*\bset\b[^;]*\bpublication\b/i,
    /insert\s+into\s+(?:public\.)?countries\s*\([^)]*\bpublication\b/i,
    /do\s+update\s+set[^;]*\bpublication\b/i,
  ]

  it("no migration file updates publication, inserts a country with it, or upserts it", () => {
    for (const name of readdirSync("db/migrations")) {
      const code = readFileSync(`db/migrations/${name}`, "utf8").replace(/--.*$/gm, "")
      for (const pattern of sets) expect(code, name).not.toMatch(pattern)
    }
  })

  it("would catch each form", () => {
    for (const statement of [
      "update public.countries set publication = 'public' where code = 'BE';",
      "update countries set name_en = 'x', publication = 'test';",
      "insert into countries (code, name_en, publication) values ('BE', 'Belgium', 'public');",
      "insert into public.countries (code) values ('BE') on conflict (code) do update set publication = 'public';",
    ])
      expect(
        sets.some((pattern) => pattern.test(statement)),
        statement,
      ).toBe(true)
  })
})
