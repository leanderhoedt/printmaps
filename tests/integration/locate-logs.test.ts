import { createServer } from "node:net"

import { NextRequest } from "next/server"
import { afterAll, describe, expect, it, vi } from "vitest"

import { GET } from "../../app/api/shops/route"
import { endPools } from "../../lib/db/pool"

// Ticket 27 (FR-012, docs/05): a view around a visitor's location reaches the server in 2 decimals only, and the
// server's logs never hold it, even when the search fails (the one place the search path logs).
const real = process.env.DATABASE_URL_PUBLIC
afterAll(async () => {
  process.env.DATABASE_URL_PUBLIC = real
  await endPools()
})

describe("locate: what the server logs", () => {
  it("a failing search around a location logs no coordinate", async () => {
    const probe = createServer()
    const port = await new Promise<number>((resolve) =>
      probe.listen(0, "127.0.0.1", () => resolve((probe.address() as { port: number }).port)),
    )
    probe.close() // nothing listens there now: every query fails
    process.env.DATABASE_URL_PUBLIC = `postgres://atlas_public:x@127.0.0.1:${port}/atlas`
    await endPools()
    const logged: unknown[][] = []
    const spies = (["error", "warn", "info", "log"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation((...args) => void logged.push(args)),
    )
    try {
      const answer = await GET(
        new NextRequest("http://localhost/api/shops?bbox=3.68,51.02,3.78,51.08&process=digital"),
      )
      expect(answer.status).toBe(503)
    } finally {
      for (const spy of spies) spy.mockRestore()
    }
    expect(logged.length).toBeGreaterThan(0) // the failure is logged…
    const text = JSON.stringify(logged)
    for (const value of ["3.68", "51.02", "3.78", "51.08"]) expect(text).not.toContain(value) // …without the view
  })
})
