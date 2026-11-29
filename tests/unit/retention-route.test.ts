import { afterEach, describe, expect, it, vi } from "vitest"

// Ticket 61 (FR-051): the retention route runs the job only for `Bearer $CRON_SECRET`, and answers counts only.
vi.mock("server-only", () => ({}))
const SHOP = "d0000000-0000-4000-8000-000000000001"
const purge = vi.fn(async () => ({
  counts: { inactivity_notices: 0, abuse_fingerprints: 3 },
  released: [SHOP],
}))
const revalidateTag = vi.fn()
vi.mock("@/lib/retention", () => ({ purge }))
vi.mock("next/cache", () => ({ revalidateTag }))
// The job uses the scheduled jobs' pool, which waits for a cold database (lib/db/pool.ts), not a visitor's.
const JOB_POOL = { pool: "job" }
vi.mock("@/lib/db/pool", () => ({ appDb: () => ({ pool: "app" }), jobDb: () => JOB_POOL }))
const { GET } = await import("../../app/api/cron/retention/route")
const call = (authorization?: string) =>
  GET(
    new Request("http://localhost/api/cron/retention", {
      headers: authorization ? { authorization } : {},
    }) as never,
  )

afterEach(() => {
  vi.unstubAllEnvs()
  purge.mockClear()
  revalidateTag.mockClear()
})

describe("GET /api/cron/retention", () => {
  it("never runs without a configured secret, nor with a wrong one", async () => {
    vi.stubEnv("CRON_SECRET", "")
    expect((await call("Bearer ")).status).toBe(401)
    vi.stubEnv("CRON_SECRET", "s3cret-value")
    for (const header of [undefined, "Bearer s3cret-valuE", "Bearer s3cret-value2", "s3cret-value"])
      expect((await call(header)).status, header).toBe(401)
    expect(purge).not.toHaveBeenCalled()
  })

  it("runs the job for the scheduler's secret and answers its counts", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret-value")
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3100")
    const response = await call("Bearer s3cret-value")
    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(await response.json()).toEqual({
      counts: { inactivity_notices: 0, abuse_fingerprints: 3 },
    })
    expect(purge).toHaveBeenCalledWith(
      expect.objectContaining({ db: JOB_POOL, signInUrl: "http://localhost:3100/login" }),
    )
    // A released listing's public pages expire at once; the answer never names it.
    expect(revalidateTag).toHaveBeenCalledWith(`shop:${SHOP}`, { expire: 0 })
  })
})
