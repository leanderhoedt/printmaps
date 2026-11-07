import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  publish,
  restore,
  setPrecision,
  staffListings,
  suppress,
  type Actor,
} from "../../lib/listings"
import { isPublishedSlug } from "../../lib/shops/listing-status"
import { testDb } from "../support/db"

// Ticket 25 (FR-019, FR-034, FR-035, FR-048, FR-049; TEST-SEAMS S2, S4): editors publish, suppress and restore listings
// and change their precision through lib/listings and the functions of migration 0009. Only staff with a code entered
// in this session may; each change applies once, from the state the editor saw, with its audit event; a suppressed
// listing answers exactly as one that never existed.
const db = testDb()
const app = db.pools.app
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const EDITOR = "c0000000-0000-4000-8000-000000000002"
const STRANGER = "c0000000-0000-4000-8000-000000000005"
const REASON = "Checked against the shop's own website"

/** A Better Auth session for the account, with a factor, stepped up unless `stepUp` is false. */
async function session(userId: string, stepUp = true): Promise<Actor> {
  const [s] = await db.asAdmin<{ id: string }>(
    `insert into auth.session ("expiresAt", token, "userId") values (now() + interval '1 day', $1, $2) returning id`,
    [`t25-${userId}-${Math.random()}`, userId],
  )
  if (stepUp) {
    const [f] = await db.asAdmin<{ id: string }>(
      `insert into public.staff_factors (user_id, secret_ciphertext) values ($1, 'sealed')
       on conflict (user_id) do update set user_id = excluded.user_id returning id`, // one factor per account
      [userId],
    )
    await db.asAdmin(
      "insert into public.staff_step_ups (session_id, user_id, factor_id) values ($1, $2, $3)",
      [s!.id, userId, f!.id],
    )
  }
  return { userId, sessionId: s!.id }
}
let editor: Actor
beforeAll(async () => {
  editor = await session(EDITOR)
})
afterAll(async () => {
  await db.asAdmin('delete from auth.session where "userId" in ($1, $2) and token like $3', [
    EDITOR,
    STRANGER,
    "t25-%",
  ])
  await db.asAdmin("delete from public.staff_factors where user_id in ($1, $2)", [EDITOR, STRANGER])
  await db.end()
})

const statusOf = async (shop: string) =>
  (
    await db.asAdmin<{ s: string }>("select listing_status as s from public.shops where id = $1", [
      shop,
    ])
  )[0]!.s
const setStatus = (shop: string, status: string) =>
  db.asAdmin(
    "update public.shops set listing_status = $2, status_reason = null, status_changed_at = null where id = $1",
    [shop, status],
  )
const events = (shop: string) =>
  db.asAdmin<{ actor: string; action: string; details: Record<string, string>; db_role: string }>(
    "select actor, action, details, db_role from public.audit_events where details->>'shop' = $1 order by id",
    [shop],
  )
const publicIds = async () =>
  (await db.asPublic<{ id: string }>("select id from public.public_shops")).map((r) => r.id)
const searched = async (place: string) =>
  (
    await db.asPublic<{ id: string }>("select id from public.search_shops($1, 50, null)", [place])
  ).map((r) => r.id)

describe("publishing (S2)", () => {
  it("publishes a draft: it appears in the projections and the search, with an audit event naming actor and reason", async () => {
    const before = (await events(D(17))).length
    try {
      expect(await publish(app, editor, D(17), "draft", REASON)).toBe("done")
      expect(await publicIds()).toContain(D(17))
      expect(await searched("ghent")).toContain(D(17))
      expect(await isPublishedSlug("demo-draft-17")).toBe(true)
      const [event] = (await events(D(17))).slice(before)
      expect(event).toMatchObject({
        actor: EDITOR,
        action: "listing.published",
        db_role: "listing_publisher",
        details: { from: "draft", to: "published", reason: REASON, slug: "demo-draft-17" },
      })
    } finally {
      await setStatus(D(17), "draft")
      await db.asAdmin("update public.shops set catalogue_number = null where id = $1", [D(17)])
    }
  })

  it("suppresses a listing so that it answers as one that never existed, and restores it", async () => {
    try {
      expect(await suppress(app, editor, D(1), REASON)).toBe("done")
      expect(await publicIds()).not.toContain(D(1))
      expect(await searched("ghent")).not.toContain(D(1))
      expect(await isPublishedSlug("demo-print-house-01")).toBe(
        await isPublishedSlug("no-such-shop"),
      )
      expect(
        await db.asPublic("select * from public.public_shop_capabilities where shop_id = $1", [
          D(1),
        ]),
      ).toEqual([])
      const queue = (await staffListings(app, editor))!.find((l) => l.id === D(1))!
      expect(queue).toMatchObject({ status: "suppressed", reason: REASON })
      expect(queue.changedAt).not.toBeNull()
      expect(await restore(app, editor, D(1), "Shop asked to be listed again")).toBe("done")
      expect(await publicIds()).toContain(D(1))
      expect((await events(D(1))).slice(-2).map((e) => e.action)).toEqual([
        "listing.suppressed",
        "listing.restored",
      ])
    } finally {
      await setStatus(D(1), "published")
    }
  })

  it("refuses a change that does not exist, an exact listing without a point and a reason out of bounds", async () => {
    const before = (await events(D(1))).length
    expect(await publish(app, editor, D(1), "published", REASON)).toBe("invalid") // already published
    expect(await restore(app, editor, D(17), REASON)).toBe("conflict") // a draft is not suppressed
    expect(await suppress(app, editor, D(1), "  ok ")).toBe("invalid")
    expect(await suppress(app, editor, D(1), "x".repeat(501))).toBe("invalid")
    expect(await setPrecision(app, editor, D(1), "exact", "exact", REASON)).toBe("invalid")
    const [point] = await db.asAdmin<{ location: string }>(
      "select location::text from public.shops where id = $1",
      [D(17)],
    )
    await db.asAdmin("update public.shops set location = null where id = $1", [D(17)])
    try {
      expect(await publish(app, editor, D(17), "draft", REASON)).toBe("invalid")
    } finally {
      await db.asAdmin("update public.shops set location = $2 where id = $1", [
        D(17),
        point!.location,
      ])
    }
    expect(await statusOf(D(1))).toBe("published")
    expect(await statusOf(D(17))).toBe("draft")
    expect((await events(D(1))).length).toBe(before)
  })

  it("lets only staff with a code entered in this session act: not a stranger, not an editor without a step-up", async () => {
    const stranger = await session(STRANGER)
    const unverified = await session(EDITOR, false)
    const forged = { userId: EDITOR, sessionId: stranger.sessionId } // another account's session
    for (const actor of [stranger, unverified, forged]) {
      expect(await suppress(app, actor, D(1), REASON), JSON.stringify(actor)).toBe("refused")
      expect(await staffListings(app, actor)).toBeNull()
    }
    expect(await statusOf(D(1))).toBe("published")
    // The database refuses the rest: the public role runs none of it, and the app role writes no listing directly.
    await expect(
      db.asPublic(
        "select public.change_listing_status($1, $2, $3, 'published', 'suppressed', $4)",
        [editor.userId, editor.sessionId, D(1), REASON],
      ),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(
      db.asApp("update public.shops set listing_status = 'suppressed' where id = $1", [D(1)]),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(db.asApp("select status_reason from public.shops")).rejects.toMatchObject({
      code: "42501",
    })
  })

  it("two editors at once: one change applies, the other is told the listing changed, and one event is written", async () => {
    const second = await session(EDITOR)
    const before = (await events(D(9))).length
    try {
      const outcomes = await Promise.all([
        suppress(app, editor, D(9), REASON),
        suppress(app, second, D(9), "Duplicate of another listing"),
      ])
      expect(outcomes.sort()).toEqual(["conflict", "done"])
      expect((await events(D(9))).length).toBe(before + 1)
    } finally {
      await setStatus(D(9), "published")
    }
  })

  it("changing the precision to city removes the stored point from every public answer, and back", async () => {
    const [stored] = await db.asAdmin<{ lng: number; lat: number }>(
      `select extensions.st_x(location::extensions.geometry) as lng, extensions.st_y(location::extensions.geometry) as lat
       from public.shops where id = $1`,
      [D(1)],
    )
    const answers = async () =>
      JSON.stringify([
        await db.asPublic("select * from public.search_shops('ghent', 50, null)"),
        await db.asPublic("select * from public.public_shops where id = $1", [D(1)]),
      ])
    const holdsPoint = (text: string) =>
      text.includes(String(stored!.lng)) && text.includes(String(stored!.lat))
    expect(holdsPoint(await answers())).toBe(true) // exact: the published point is the marker
    try {
      expect(await setPrecision(app, editor, D(1), "exact", "city", REASON)).toBe("done")
      expect(holdsPoint(await answers())).toBe(false)
      const [row] = await db.asPublic<{ marker_lng: number; marker_lat: number }>(
        "select marker_lng, marker_lat from public.search_shops('ghent', 50, null) where id = $1",
        [D(1)],
      )
      expect([row!.marker_lng, row!.marker_lat]).toEqual([3.725, 51.054]) // Ghent's reference point
      expect(await setPrecision(app, editor, D(1), "exact", "hidden", REASON)).toBe("conflict") // it is city now
    } finally {
      await db.asAdmin("update public.shops set location_precision = 'exact' where id = $1", [D(1)])
    }
  })

  it("lists every listing for staff with its reason and date, never a point", async () => {
    const listings = (await staffListings(app, editor))!
    expect(listings.map((l) => l.id)).toEqual(expect.arrayContaining([D(1), D(15), D(17)]))
    expect(Object.keys(listings[0]!).sort()).toEqual([
      "changedAt",
      "hasPoint",
      "id",
      "name",
      "place",
      "precision",
      "reason",
      "slug",
      "status",
    ])
  })
})
