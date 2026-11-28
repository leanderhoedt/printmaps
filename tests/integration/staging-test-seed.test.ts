import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { parse, stringify } from "yaml"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { targetHost } from "../../lib/demo-mode"
import { STAGING_TEST_SOURCE } from "../../lib/staging-test"
import { readContentDir, readTaxonomy, syncTaxonomy } from "../../scripts/content-sync"
import { guardFailures, stagingTestExpected, stagingTestItems } from "../../scripts/data-guard"
import { seedTarget } from "../../scripts/db"
import { testDb } from "../support/db"

// STAGING-CONFIG §7 (owner 2026-11-28, D-082): the staging test data loads idempotently into the named host only, the
// public reads it like any place or active term, content:sync leaves it alone, and the data guard lists it everywhere
// but the named staging host. The suite removes it again.
const db = testDb()
const sql = readFileSync(new URL("../../db/staging-test.sql", import.meta.url), "utf8")
const remove = async () => {
  await db.asAdmin("delete from public.taxonomy_terms where starts_with(id, 'staging_test_')")
  await db.asAdmin("delete from public.places where source_id = $1", [STAGING_TEST_SOURCE])
  await db.asAdmin("delete from public.sources where id = $1", [STAGING_TEST_SOURCE])
}
beforeAll(async () => {
  await remove()
  await db.pools.admin.query(sql)
  await db.pools.admin.query(sql)
})
afterAll(async () => {
  await remove()
  await db.end()
})

const STAGING = "postgresql://neondb_owner:x@ep-staging.eu-central-1.aws.neon.tech/neondb"

describe("the staging test data", () => {
  // The commands themselves, as the operator runs them (`pnpm -s`, stdout and stderr), against the local database.
  const pnpm = (args: string[], env: Record<string, string> = {}) => {
    try {
      const out = execFileSync("pnpm", ["-s", ...args], {
        env: { ...process.env, ...env },
        encoding: "utf8",
        stdio: "pipe",
      })
      return { code: 0, out, err: "" }
    } catch (error) {
      const e = error as { status: number; stdout: string; stderr: string }
      return { code: e.status, out: e.stdout, err: e.stderr }
    }
  }
  const localHost = targetHost(process.env.DATABASE_URL_ADMIN)!
  const places = async () =>
    (await db.asAdmin("select 1 from public.places where source_id = $1", [STAGING_TEST_SOURCE]))
      .length

  it("`pnpm db:seed` loads it only with --staging-test-on and the database's own host", async () => {
    await remove()
    for (const args of [
      ["--staging-test-on", "ep-other.eu-central-1.aws.neon.tech"],
      ["--staging-tests-on", localHost],
      ["--staging-test-on", localHost, "extra"],
      [],
    ]) {
      const run = pnpm(["db:seed", ...args])
      expect(run.code, args.join(" ")).toBe(1)
      expect(run.err).toMatch(/Refusing|Usage/)
      expect(await places()).toBe(0)
    }
    // A `--` that pnpm passes through is not an argument.
    expect(pnpm(["db:seed", "--", "--staging-test-on", localHost]).code).toBe(0)
    expect(await places()).toBe(3)
  })

  it("`pnpm data:guard` lists it, unless told this database's host", () => {
    // The local demo data fails the guard either way (DEMO_MODE=false), so the output decides.
    const unflagged = pnpm(["data:guard"], { DEMO_MODE: "false" })
    expect(unflagged.code).toBe(1)
    expect(unflagged.err).toContain('staging test term "staging_test_capability_a"')
    const flagged = pnpm(["data:guard", "--staging-test-on", localHost], { DEMO_MODE: "false" })
    expect(flagged.err).not.toContain("staging test")
    expect(flagged.out).toContain("Staging test data, expected on this host: 7 items.")
    const elsewhere = pnpm(
      ["data:guard", "--staging-test-on", "ep-other.eu-central-1.aws.neon.tech"],
      {
        DEMO_MODE: "false",
      },
    )
    expect(elsewhere.err).toContain('staging test place "staging-test-town-a"')
  })

  it("loads into the named host only, and a second run changes nothing", async () => {
    expect(seedTarget(STAGING, "ep-staging.eu-central-1.aws.neon.tech", "--staging-test-on")).toBe(
      "ep-staging.eu-central-1.aws.neon.tech",
    )
    expect(() => seedTarget(STAGING, undefined, "--staging-test-on")).toThrow(
      /pass --staging-test-on ep-staging/,
    )
    expect(() =>
      seedTarget(STAGING, "ep-prod.eu-central-1.aws.neon.tech", "--staging-test-on"),
    ).toThrow(/Refusing/)
    expect(await stagingTestItems(db.pools.admin)).toEqual([
      'staging test place "staging-test-town-a"',
      'staging test place "staging-test-town-b"',
      'staging test place "staging-test-town-c"',
      'staging test source "Staging test data"',
      'staging test term "staging_test_capability_a"',
      'staging test term "staging_test_capability_b"',
      'staging test term "staging_test_finishing_c"',
    ])
  })

  it("reads publicly like any place and active term", async () => {
    const places = await db.asPublic<{ slug: string }>(
      "select slug from public.places where starts_with(slug, 'staging-test-') order by slug",
    )
    expect(places.map((p) => p.slug)).toEqual([
      "staging-test-town-a",
      "staging-test-town-b",
      "staging-test-town-c",
    ])
    const terms = await db.asPublic<{ id: string; active: boolean }>(
      "select id, active from public.taxonomy_terms where starts_with(id, 'staging_test_') order by id",
    )
    expect(terms).toEqual([
      { id: "staging_test_capability_a", active: true },
      { id: "staging_test_capability_b", active: true },
      { id: "staging_test_finishing_c", active: true },
    ])
  })

  it("is left alone by content:sync, and content/taxonomy may never use its id prefix", async () => {
    const before = await db.asAdmin(
      "select * from public.taxonomy_terms where starts_with(id, 'staging_test_') order by id",
    )
    await syncTaxonomy(db.pools.admin, readContentDir(), { demo: true })
    expect(
      await db.asAdmin(
        "select * from public.taxonomy_terms where starts_with(id, 'staging_test_') order by id",
      ),
    ).toEqual(before)
    const content = readContentDir()
    const terms = parse(content["processes.yaml"]!) as Record<string, unknown>[]
    const reserved = { ...terms[0], id: "staging_test_real", label: "Reserved" }
    expect(() =>
      readTaxonomy(
        { ...content, "processes.yaml": stringify([...terms, reserved]) },
        { demo: true },
      ),
    ).toThrow(/staging_test_real.*reserved for staging test data/)
  })

  it("is expected only on the host the guard is told, so anywhere else it fails the check", () => {
    expect(stagingTestExpected(STAGING, "ep-staging.eu-central-1.aws.neon.tech")).toBe(true)
    expect(stagingTestExpected(STAGING, undefined)).toBe(false)
    expect(stagingTestExpected(STAGING, "ep-prod.eu-central-1.aws.neon.tech")).toBe(false)
    // What fails: staging test data counts unless expected; nothing else is ever excused.
    const found = { demo: [], osm: [], staging: ['staging test term "staging_test_capability_a"'] }
    expect(Object.values(guardFailures(found, false)).flat()).toEqual(found.staging)
    expect(Object.values(guardFailures(found, true)).flat()).toEqual([])
    expect(guardFailures({ ...found, demo: ["d"], osm: ["o"] }, true)).toEqual({
      demo: ["d"],
      staging: [],
      osm: ["o"],
    })
    // No host in the URL (a socket or PGHOST would decide): never expected, even for an empty name.
    expect(stagingTestExpected("postgresql:///neondb", "")).toBe(false)
    expect(
      stagingTestExpected(
        `${STAGING}?host=ep-prod.eu-central-1.aws.neon.tech`,
        "ep-staging.eu-central-1.aws.neon.tech",
      ),
    ).toBe(false)
  })
})
