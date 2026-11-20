import { createServer, type Server } from "node:net"
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server"
import { NextRequest } from "next/server"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { endPools } from "../../lib/db/pool"
import { config, proxy } from "../../proxy"
import { signIn, testAuth } from "../support/auth"
import { testDb } from "../support/db"
import { removeStaffAccounts, runPrefix, staffUser } from "../support/staff-session"

// ADR-0007 §4 and its amendment: the status check covers every path under a listing, and fails closed with a generic,
// uncacheable 503 when the database refuses connections (at once) or never answers (after the 2-second timeout), so
// no profile is served unchecked and no internal detail reaches the visitor. The HTTP 404s are in tests/e2e (S6).

const listen = (server: Server) =>
  new Promise<number>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve((server.address() as { port: number }).port)),
  )
const silent = createServer(() => {}) // accepts connections and never answers
let silentDatabase = ""
let closedDatabase = ""
const real = process.env.DATABASE_URL_PUBLIC
const realApp = process.env.DATABASE_URL_APP
beforeAll(async () => {
  silentDatabase = `postgres://atlas_public:x@127.0.0.1:${await listen(silent)}/atlas`
  const probe = createServer()
  closedDatabase = `postgres://atlas_public:x@127.0.0.1:${await listen(probe)}/atlas`
  probe.close() // nothing listens on that port any more
})
afterAll(async () => {
  silent.close()
  process.env.DATABASE_URL_PUBLIC = real
  process.env.DATABASE_URL_APP = realApp
  await endPools()
})

const statusCheck = async (database: string, path = "/shops/demo-print-house-01") => {
  process.env.DATABASE_URL_PUBLIC = database
  await endPools() // the next query connects to this database
  return proxy(new NextRequest(`http://localhost${path}`))
}

describe("proxy status check", () => {
  it("covers every path under /shops/:slug", () => {
    for (const url of ["/shops/a", "/shops/a/", "/shops/a/opengraph-image", "/shops/a/b/c"]) {
      expect(unstable_doesMiddlewareMatch({ config, url }), url).toBe(true)
    }
    expect(unstable_doesMiddlewareMatch({ config, url: "/shops" })).toBe(false)
  })

  it("covers every place page and what lies under it (ticket 40)", () => {
    for (const url of [
      "/places/be/ghent",
      "/places/be/gent",
      "/places/be/ghent/opengraph-image",
      "/capabilities/digital", // ticket 41
    ])
      expect(unstable_doesMiddlewareMatch({ config, url }), url).toBe(true)
  })

  it.each(["/places/be/ghent", "/capabilities/digital"])(
    "answers the same 503 for %s when the database refuses connections (tickets 40 and 41)",
    async (path) => {
      const res = await statusCheck(closedDatabase, path)
      expect(res.status).toBe(503)
      expect(res.headers.get("cache-control")).toBe("no-store")
    },
  )

  it("writes the address it offers to try again as text, whatever the link carried", async () => {
    const res = await statusCheck(
      closedDatabase,
      '/shops/demo-print-house-01?q="><script>alert(1)</script>&x=1',
    )
    expect(res.status).toBe(503)
    const page = await res.text()
    expect(page).not.toContain("<script") // the address comes percent-encoded…
    expect(page).toContain("%3Cscript%3E")
    expect(page).toContain("&#38;x=1") // …and what it keeps as is, escaped
  })

  // [case, database, elapsed ms at least, below]: refused fails at once, a silent database at the 2 s timeout.
  it.each([
    ["refuses connections", () => closedDatabase, 0, 1_000],
    ["never answers", () => silentDatabase, 1_900, 3_000],
  ])(
    "answers a generic, uncacheable 503 when the database %s",
    async (_case, database, atLeastMs, belowMs) => {
      const started = Date.now()
      const res = await statusCheck(database())
      const elapsed = Date.now() - started
      expect(elapsed).toBeGreaterThanOrEqual(atLeastMs)
      expect(elapsed).toBeLessThan(belowMs)
      expect(res.status).toBe(503)
      expect(res.headers.get("retry-after")).toBe("60")
      expect(res.headers.get("cache-control")).toBe("no-store")
      // An accessible page of its own (owner 2026-11-19, section 11), with nothing internal in it and no script.
      expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8")
      const page = await res.text()
      expect(page).toContain('<html lang="en">')
      expect(page).toContain("<h1>Something went wrong on our side.</h1>")
      expect(page).toContain(
        "<p>Print Shop Atlas is temporarily unavailable. Please try again in a minute.</p>",
      )
      expect(page).toContain('<a href="/shops/demo-print-house-01">Try again</a>')
      expect(page).not.toMatch(/<script|timeout|ECONN|postgres/i)
    },
  )

  it("D-046 (accepted limitation): /admin answers 503 to any session whose roles cannot be read, 404 without one", async () => {
    // Accounts of this test's own (an admin and an account without a role), never the seeded ones' sessions.
    const db = testDb()
    const prefix = runPrefix("d046")
    const [own, none] = [await staffUser(db, prefix, "admin"), await staffUser(db, prefix, null)]
    try {
      const { auth, end } = testAuth()
      const admin = (await signIn(auth, own.email)).get("cookie")!
      const stranger = (await signIn(auth, none.email)).get("cookie")!
      await end()
      const admitted = (cookie?: string) =>
        proxy(new NextRequest("http://localhost/admin", cookie ? { headers: { cookie } } : {}))
      // The staff tables are down, the session store is up: neither session counts as staff, both get the outage answer.
      process.env.DATABASE_URL_APP = closedDatabase.replace("atlas_public", "atlas_app")
      await endPools()
      for (const cookie of [admin, stranger]) {
        const res = await admitted(cookie)
        expect(res.status).toBe(503)
        expect(res.headers.get("retry-after")).toBe("60")
      }
      // Everything is down (endPools also ends the session store's pool): still 503 with a session, 404 without.
      await endPools()
      expect((await admitted(admin)).status).toBe(503)
      expect((await admitted()).headers.get("x-middleware-rewrite")).toContain("/_admin-not-found")
    } finally {
      await removeStaffAccounts(db) // their sessions go with them
      await db.end()
    }
  })
})
