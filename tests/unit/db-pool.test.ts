import { beforeEach, describe, expect, it, vi } from "vitest"

// Production, 2026-11-29: Neon's free plan stops an idle compute after five minutes, so the half-hourly retention
// Schedule always met a cold one, and two runs failed on the 2-second connect timeout. Scheduled jobs get their own
// atlas_app pool that waits for a cold compute; visitors' pools keep ADR-0007 §4's 2-second fail-fast.
vi.mock("server-only", () => ({}))
vi.mock("@/lib/monitoring", () => ({ report: () => {} }))
const made: Record<string, unknown>[] = []
vi.mock("pg", async (importOriginal) => {
  const pg = ((await importOriginal()) as { default: Record<string, unknown> }).default
  class Pool {
    constructor(options: Record<string, unknown>) {
      made.push(options)
    }
    on() {}
  }
  return { default: { ...pg, Pool } }
})

const URLS = {
  DATABASE_URL_PUBLIC: "postgresql://atlas_public:x@db.test/atlas?sslmode=require",
  DATABASE_URL_APP: "postgresql://atlas_app:x@db.test/atlas?sslmode=require",
  DATABASE_URL_AUTH: "postgresql://atlas_auth:x@db.test/atlas?sslmode=require",
}
const load = async () => {
  vi.resetModules()
  made.length = 0
  for (const [k, v] of Object.entries(URLS)) vi.stubEnv(k, v)
  return import("@/lib/db/pool")
}

beforeEach(() => vi.unstubAllEnvs())

describe("database pools", () => {
  it("visitors' pools fail fast: 2 seconds to connect and to answer", async () => {
    const { publicDb, appDb, authDb } = await load()
    publicDb()
    appDb()
    authDb()
    expect(made).toHaveLength(3)
    for (const options of made)
      expect(options).toMatchObject({
        connectionTimeoutMillis: 2_000,
        statement_timeout: 2_000,
        query_timeout: 2_000,
      })
  })

  it("scheduled jobs wait up to 10 seconds for a cold database, as atlas_app, but statements still stop at 2", async () => {
    const { appDb, jobDb } = await load()
    const job = jobDb()
    expect(job).not.toBe(appDb())
    expect(jobDb()).toBe(job)
    expect(made[0]).toMatchObject({
      connectionString: URLS.DATABASE_URL_APP,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 2_000,
      query_timeout: 2_000,
    })
  })
})
