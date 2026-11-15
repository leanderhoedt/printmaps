import { NextRequest } from "next/server"
import { describe, expect, it, vi } from "vitest"

// Ticket 27 (FR-012, docs/05): a view around a visitor's location reaches the server in 2 decimals only, and the
// server's own logs never hold it, even when the search fails after reading it (the one place the search path logs).
// The search is made to fail as the database does under load (a read timeout), after it received the parsed view; the
// gazetteer and the facets are the real ones.
// Outside Next.js the cached reads' cache calls do nothing.
vi.mock("next/cache", async (original) => ({
  ...(await original<typeof import("next/cache")>()),
  cacheLife: () => {},
  cacheTag: () => {},
}))
const received: unknown[] = []
vi.mock("../../lib/discovery/search", async (original) => ({
  ...(await original<typeof import("../../lib/discovery/search")>()),
  searchShops: async (search: { bbox?: unknown }) => {
    received.push(search.bbox)
    throw new Error("Search failed: Query read timeout")
  },
}))

describe("locate: what the server logs", () => {
  it("a search around a location that fails logs the failure, never the view", async () => {
    const { GET } = await import("../../app/api/shops/route")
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
    expect(received, JSON.stringify(logged)).toEqual([[3.68, 51.02, 3.78, 51.08]]) // the search got the view, in 2 decimals
    expect(logged.length).toBeGreaterThan(0) // the failure is logged…
    const text = JSON.stringify(logged)
    for (const value of ["3.68", "51.02", "3.78", "51.08", "bbox"])
      expect(text).not.toContain(value) // …not the view
  })
})
