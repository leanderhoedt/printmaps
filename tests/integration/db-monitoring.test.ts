import { afterAll, afterEach, describe, expect, it, vi } from "vitest"

import { authDb, endPools, publicDb } from "../../lib/db/pool"

// Ticket 66 (owner 2026-11-18: "Finish monitoring instrumentation"): a slow statement reaches monitoring with its pool's
// role and its duration only, never its text or its values; a fast one does not.
afterEach(() => vi.restoreAllMocks())
afterAll(() => endPools())

describe("database monitoring", () => {
  it("reports a statement over 500 ms as db_slow, without its SQL or values", async () => {
    await publicDb().query("select 1") // a warm connection first: connecting is not a statement
    const lines: string[] = []
    vi.spyOn(console, "error").mockImplementation((line: string) => void lines.push(line))
    await publicDb().query("select 1 where $1::text = 'fast'", ["fast"])
    expect(lines).toEqual([])
    await publicDb().query("select pg_sleep(0.7), $1::text as secret_value", ["value-xyz"])
    expect(lines).toHaveLength(1)
    const event = JSON.parse(lines[0]!)
    expect(event).toMatchObject({ event: "db_slow", level: "warning", role: "DATABASE_URL_PUBLIC" })
    expect(event.ms).toBeGreaterThanOrEqual(600)
    // How full the pool was, as counts (owner 2026-11-19 section 12): this statement held one of its connections.
    expect(event).toMatchObject({ waiting: 0 })
    expect(event.open).toBeGreaterThanOrEqual(1)
    expect(event.idle).toBeGreaterThanOrEqual(0)
    expect(lines[0]).not.toMatch(/pg_sleep|value-xyz|secret_value/)
  })

  it("times a transaction's own client too (Better Auth and the app's transactions use one)", async () => {
    const client = await authDb().connect()
    const lines: string[] = []
    vi.spyOn(console, "error").mockImplementation((line: string) => void lines.push(line))
    try {
      await client.query("select pg_sleep(0.6)")
    } finally {
      client.release()
    }
    expect(lines).toHaveLength(1)
    expect(JSON.parse(lines[0]!)).toMatchObject({ event: "db_slow", role: "DATABASE_URL_AUTH" })
  })
})
