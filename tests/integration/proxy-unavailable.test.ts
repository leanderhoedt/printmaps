import { createServer, type Server } from "node:net"
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server"
import { NextRequest } from "next/server"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { endPools } from "../../lib/db/pool"
import { config, proxy } from "../../proxy"
import { signIn, testAuth } from "../support/auth"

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

const statusCheck = async (database: string) => {
  process.env.DATABASE_URL_PUBLIC = database
  await endPools() // the next query connects to this database
  return proxy(new NextRequest("http://localhost/shops/demo-print-house-01"))
}

describe("proxy status check", () => {
  it("covers every path under /shops/:slug", () => {
    for (const url of ["/shops/a", "/shops/a/", "/shops/a/opengraph-image", "/shops/a/b/c"]) {
      expect(unstable_doesMiddlewareMatch({ config, url }), url).toBe(true)
    }
    expect(unstable_doesMiddlewareMatch({ config, url: "/shops" })).toBe(false)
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
      expect(await res.text()).toBe(
        "Print Shop Atlas is temporarily unavailable. Please try again in a minute.",
      )
    },
  )

  it("D-046: /admin answers the outage's 503 to a request with a session, and the ordinary 404 to one without", async () => {
    const { auth, end } = testAuth()
    const cookie = (await signIn(auth, "u-admin@fixtures.example.test")).get("cookie")!
    await end()
    process.env.DATABASE_URL_APP = closedDatabase.replace("atlas_public", "atlas_app")
    await endPools()
    const withSession = await proxy(
      new NextRequest("http://localhost/admin", { headers: { cookie } }),
    )
    expect(withSession.status).toBe(503)
    expect(withSession.headers.get("retry-after")).toBe("60")
    const without = await proxy(new NextRequest("http://localhost/admin"))
    expect(without.headers.get("x-middleware-rewrite")).toContain("/_admin-not-found")
  })
})
