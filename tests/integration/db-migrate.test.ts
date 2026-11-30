import { spawnSync } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import pg from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { migrate, passwordRoles, seedTarget } from "../../scripts/db"

// Ticket 80 (ADR-0008): version-controlled migrations, each applied once, in name order, in its own transaction, and
// never silently changed after it was applied. Runs against a scratch database beside the app's.
const ADMIN = process.env.DATABASE_URL_ADMIN!
const scratch = (() => {
  const url = new URL(ADMIN)
  url.pathname = "/atlas_migrate_test"
  return url.href
})()
const maintenance = async (sql: string) => {
  const url = new URL(ADMIN)
  url.pathname = "/postgres"
  const client = new pg.Client({ connectionString: url.href })
  await client.connect()
  try {
    await client.query(sql)
  } finally {
    await client.end()
  }
}
const query = async (sql: string) => {
  const client = new pg.Client({ connectionString: scratch })
  await client.connect()
  try {
    return (await client.query(sql)).rows
  } finally {
    await client.end()
  }
}

let dir: string
beforeAll(async () => {
  await maintenance("drop database if exists atlas_migrate_test with (force)")
  await maintenance("create database atlas_migrate_test")
  dir = mkdtempSync(join(tmpdir(), "migrations-"))
})
afterAll(() => maintenance("drop database if exists atlas_migrate_test with (force)"))

describe("db migrate", () => {
  it("applies new files once, in name order, and records each with its checksum", async () => {
    writeFileSync(join(dir, "0002_b.sql"), "insert into t values (2);")
    writeFileSync(join(dir, "0001_a.sql"), "create table t (n int);")
    expect(await migrate(scratch, dir)).toEqual(["0001_a.sql", "0002_b.sql"])
    expect(await migrate(scratch, dir)).toEqual([])
    expect(await query("select n from t")).toEqual([{ n: 2 }])
    expect(
      (await query("select name from public.schema_migrations order by name")).map((r) => r.name),
    ).toEqual(["0001_a.sql", "0002_b.sql"])
  })

  it("refuses an applied file that was edited, naming it", async () => {
    writeFileSync(join(dir, "0001_a.sql"), "create table t (n bigint);")
    await expect(migrate(scratch, dir)).rejects.toThrow(/0001_a\.sql was applied and has changed/)
    writeFileSync(join(dir, "0001_a.sql"), "create table t (n int);")
  })

  it("rolls a failing file back completely and does not record it", async () => {
    writeFileSync(join(dir, "0003_c.sql"), "insert into t values (3); select * from missing_table;")
    await expect(migrate(scratch, dir)).rejects.toThrow(/0003_c\.sql/)
    expect(await query("select n from t order by n")).toEqual([{ n: 2 }])
    expect(
      await query("select name from public.schema_migrations where name = '0003_c.sql'"),
    ).toEqual([])
  })

  it("seeds fixtures only into the host named on the command line, never one a host parameter redirects to", () => {
    const dev =
      "postgresql://neondb_owner:x@ep-dev.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full"
    expect(seedTarget(dev, "ep-dev.eu-central-1.aws.neon.tech")).toBe(
      "ep-dev.eu-central-1.aws.neon.tech",
    )
    expect(() => seedTarget(dev, undefined)).toThrow(/--fixtures-on ep-dev/)
    expect(() => seedTarget(dev, "ep-prod.eu-central-1.aws.neon.tech")).toThrow(/Refusing/)
    expect(() =>
      seedTarget(
        `${dev}&host=ep-prod.eu-central-1.aws.neon.tech`,
        "ep-dev.eu-central-1.aws.neon.tech",
      ),
    ).toThrow(/no single host/)
  })
})

// Geo-expansion ticket 04 (ADR-0008, docs/ROLES.md): a routine `pnpm db:passwords` never gives the gazetteer loader a
// password; `--loader` sets the loader's alone, for a load the owner approved.
describe("db passwords", () => {
  const run = (...flags: string[]) =>
    spawnSync(
      process.execPath,
      [
        "--experimental-strip-types",
        "--disable-warning=ExperimentalWarning",
        "scripts/db.ts",
        "passwords",
        ...flags,
      ],
      {
        encoding: "utf8",
        // Only these two URLs: the loader's carries its current local password, so setting it changes nothing.
        env: {
          NODE_ENV: "test",
          DATABASE_URL_ADMIN: ADMIN,
          DATABASE_URL_LOADER: process.env.DATABASE_URL_LOADER,
        },
      },
    )

  it("lists the routine login roles without the loader, and the loader alone with --loader", () => {
    expect(Object.values(passwordRoles("routine"))).toEqual([
      "atlas_app",
      "atlas_auth",
      "atlas_public",
      "atlas_operator",
    ])
    expect(Object.values(passwordRoles("loader"))).toEqual(["gazetteer_loader"])
  })

  it("leaves the loader alone on a routine run, even with its URL in the environment", () => {
    const routine = run()
    expect(routine.stdout).toContain("Set the passwords of no role.")
    expect(routine.stderr).toContain(
      "Not set: atlas_app, atlas_auth, atlas_public, atlas_operator.",
    )
    expect(`${routine.stdout}${routine.stderr}`).not.toContain("gazetteer_loader")
    expect(routine.status).toBe(1)
  })

  it("sets only the loader's password with --loader", () => {
    const loader = run("--loader")
    expect(loader.stdout).toContain("Set the passwords of gazetteer_loader.")
    expect(loader.status).toBe(0)
    expect(run("--everything").stderr).toContain("Usage: pnpm db:passwords [--loader]")
  })
})
