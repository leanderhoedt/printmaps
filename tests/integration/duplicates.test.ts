import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { duplicateCandidates } from "../../lib/duplicates"
import { testDb } from "../support/db"
import { staffSession } from "../support/staff-session"

// Ticket 37 (FR-022, FR-020, FR-049; TEST-SEAMS S2): duplicate candidates for staff, and the public form's hint, through
// lib/duplicates and migration 0028, against the seeded fixtures (D01, D15, D21, D22).
const db = testDb()
const app = db.pools.app
const run = `t37-${Date.now()}`
const EDITOR = "c0000000-0000-4000-8000-000000000002"
const GHENT = "a0000000-0000-4000-8000-000000000001"
const ROTTERDAM = "a0000000-0000-4000-8000-000000000005"
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
let editor: Awaited<ReturnType<typeof staffSession>>

beforeAll(async () => {
  editor = await staffSession(db, run, EDITOR)
})
afterAll(async () => {
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await db.asAdmin("delete from public.staff_factors where user_id = $1", [EDITOR])
  await db.end()
})

const candidates = (shop: Parameters<typeof duplicateCandidates>[2]) =>
  duplicateCandidates(app, editor, shop).then((rows) => rows ?? [])

describe("duplicate candidates (S2)", () => {
  it("N-DUP: the same website and the same name, legal form aside, find D01", async () => {
    const found = await candidates({
      name: "Demo Print House 01 BV",
      website: "https://www.demo-print-house-01.example/",
      place: GHENT,
    })
    expect(found).toEqual([
      expect.objectContaining({
        id: D(1),
        status: "published",
        reasons: ["website_domain", "normalized_name"],
      }),
    ])
  })

  it("a new name at D21's point finds D01 by proximity (150 m); a point far away does not", async () => {
    const near = await candidates({
      name: "Brand New Riso Corner",
      website: null,
      place: GHENT,
      point: [3.731, 51.05622],
    })
    expect(near.map((c) => c.id)).toEqual(expect.arrayContaining([D(1), D(21)]))
    expect(near.find((c) => c.id === D(1))!.reasons).toEqual(["proximity"])
    const far = await candidates({
      name: "Brand New Riso Corner",
      website: null,
      place: GHENT,
      point: [3.7, 51.03],
    })
    expect(far.map((c) => c.id)).not.toContain(D(1))
  })

  it("without a point, the same postal code is the proximity signal", async () => {
    const found = await candidates({
      name: "Brand New Riso Corner",
      website: null,
      place: GHENT,
      postalCode: "9000",
    })
    expect(found.find((c) => c.id === D(1))?.reasons).toEqual(["proximity"])
  })

  it("the country filters: named like D01 in the Netherlands finds D22, not D01", async () => {
    const found = await candidates({ name: "Demo Print House 01", website: null, place: ROTTERDAM })
    expect(found.map((c) => c.id)).toEqual([D(22)])
    expect(found[0]).toMatchObject({ status: expect.not.stringMatching(/^published$/) })
  })

  it("is for staff only; the public role cannot ask", async () => {
    expect(
      await duplicateCandidates(
        app,
        { ...editor, sessionToken: "forged" },
        {
          name: "Demo Print House 01",
          website: null,
          place: GHENT,
        },
      ),
    ).toBeNull()
    await expect(
      db.asPublic(
        "select * from public.duplicate_candidates(null, null, 'x', null, gen_random_uuid())",
      ),
    ).rejects.toMatchObject({ code: "42501" })
  })
})

describe("the public hint (FR-020, FR-049)", () => {
  const hint = (name: string, website: string | null, place = GHENT) =>
    db.asPublic<{ id: string }>("select id from public.duplicate_hint($1, $2, $3)", [
      name,
      website,
      place,
    ])

  it("names a published listing by name or website, in the same country", async () => {
    expect(await hint("Demo Print House 01 BVBA", null)).toEqual([{ id: D(1) }])
    expect(await hint("Another name", "http://demo-print-house-01.example/contact")).toEqual([
      { id: D(1) },
    ])
    expect(await hint("Demo Print House 01", null, ROTTERDAM)).toEqual([])
  })

  it("never names a pending or suppressed listing, nor by proximity", async () => {
    const [d15] = await db.asAdmin<{ name: string; website: string | null }>(
      "select name, website from public.shops where id = $1",
      [D(15)],
    )
    expect(await hint(d15!.name, d15!.website)).toEqual([])
    // A shared host says nothing.
    expect(await hint("Unrelated", "https://www.facebook.com/demo-print-house-01")).toEqual([])
  })
})
