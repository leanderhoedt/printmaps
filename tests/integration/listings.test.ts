import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { searchShops } from "../../lib/discovery/search"
import { changeStatus, setPrecision, staffListings, type Actor } from "../../lib/listings"
import { isPublishedSlug } from "../../lib/shops/listing-status"
import { testDb } from "../support/db"

// Ticket 25 (FR-019, FR-034, FR-035, FR-048, FR-049, FR-053; TEST-SEAMS S2, S4): editors publish, suppress and restore
// listings and change their precision through lib/listings and the functions of migration 0009. Only staff holding a
// live session token, from the last 12 hours, stepped up with a registered factor, may; each change applies once, from
// the state the editor saw, with its audit event; a suppressed listing answers exactly as one that never existed.
const db = testDb()
const app = db.pools.app
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const EDITOR = "c0000000-0000-4000-8000-000000000002"
const STRANGER = "c0000000-0000-4000-8000-000000000005"
const REASON = "Checked against the shop's own website"

/** A Better Auth session for the account, stepped up with a registered factor unless told otherwise. */
async function session(
  userId: string,
  { stepUp = true, registered = true, createdAgo = "1 minute", expiresIn = "1 day" } = {},
): Promise<Actor & { sessionId: string }> {
  const token = `t25-${userId}-${Math.random()}`
  const [s] = await db.asAdmin<{ id: string }>(
    `insert into auth.session ("expiresAt", "createdAt", token, "userId")
     values (now() + $1::interval, now() - $2::interval, $3, $4) returning id`,
    [expiresIn, createdAgo, token, userId],
  )
  if (stepUp) {
    const [f] = await db.asAdmin<{ id: string }>(
      `insert into public.staff_factors (user_id, secret_ciphertext, registered_at)
       values ($1, 'sealed', case when $2 then now() end)
       on conflict (user_id) do update set registered_at = excluded.registered_at returning id`, // one per account
      [userId, registered],
    )
    await db.asAdmin(
      "insert into public.staff_step_ups (session_id, user_id, factor_id) values ($1, $2, $3)",
      [s!.id, userId, f!.id],
    )
  }
  return { userId, sessionToken: token, sessionId: s!.id }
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
      expect(await changeStatus(app, editor, D(17), "draft", REASON)).toBe("done")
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
      expect(await changeStatus(app, editor, D(1), "published", REASON)).toBe("done")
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
      // The queue keeps why it was suppressed, even after a precision change (FR-034).
      expect(await setPrecision(app, editor, D(1), "exact", "city", "Works from home")).toBe("done")
      const queued = (await staffListings(app, editor))!.find((l) => l.id === D(1))!
      expect(queued).toMatchObject({ status: "suppressed", reason: REASON })
      expect(queued.changedAt).not.toBeNull()
      expect(
        await changeStatus(app, editor, D(1), "suppressed", "Shop asked to be listed again"),
      ).toBe("done")
      expect(await publicIds()).toContain(D(1))
      expect((await events(D(1))).slice(-3).map((e) => e.action)).toEqual([
        "listing.suppressed",
        "listing.precision_changed",
        "listing.restored",
      ])
    } finally {
      await setStatus(D(1), "published")
      await db.asAdmin("update public.shops set location_precision = 'exact' where id = $1", [D(1)])
    }
  })

  it("refuses a change that does not exist, an exact listing without a point and a reason out of bounds", async () => {
    const before = (await events(D(1))).length
    expect(await changeStatus(app, editor, D(17), "suppressed", REASON)).toBe("conflict") // a draft is not suppressed
    expect(await changeStatus(app, editor, D(1), "published", "  ok ")).toBe("invalid")
    expect(await changeStatus(app, editor, D(1), "published", "x".repeat(501))).toBe("invalid")
    expect(await setPrecision(app, editor, D(1), "exact", "exact", REASON)).toBe("invalid")
    // The database holds the transition table too: a published listing cannot be "published" again.
    await expect(
      db.asApp("select public.change_listing_status($1, $2, $3, 'published', 'published', $4)", [
        editor.userId,
        editor.sessionToken,
        D(1),
        REASON,
      ]),
    ).rejects.toMatchObject({ code: "22023" })
    const [point] = await db.asAdmin<{ location: string }>(
      "select location::text from public.shops where id = $1",
      [D(17)],
    )
    await db.asAdmin("update public.shops set location = null where id = $1", [D(17)])
    try {
      expect(await changeStatus(app, editor, D(17), "draft", REASON)).toBe("invalid")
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

  it("lets only staff in a live, stepped-up session from the last 12 hours act, whatever the app role knows", async () => {
    const refusedActors: [string, Actor][] = [
      ["a stranger", await session(STRANGER)],
      ["an editor without a step-up", await session(EDITOR, { stepUp: false })],
      ["an expired session", await session(EDITOR, { expiresIn: "-1 minute" })],
      ["a sign-in 13 hours ago", await session(EDITOR, { createdAgo: "13 hours" })],
      [
        "another account's session",
        { userId: EDITOR, sessionToken: (await session(STRANGER)).sessionToken },
      ],
    ]
    // The app role can read every step-up, but never a session's token: those ids are not enough.
    const [stepUp] = await db.asApp<{ session_id: string; user_id: string }>(
      "select session_id, user_id from public.staff_step_ups where user_id = $1 limit 1",
      [EDITOR],
    )
    refusedActors.push([
      "the app role with a step-up's ids",
      { userId: stepUp!.user_id, sessionToken: stepUp!.session_id },
    ])
    for (const [who, actor] of refusedActors) {
      expect(await changeStatus(app, actor, D(1), "published", REASON), who).toBe("refused")
      expect(await setPrecision(app, actor, D(1), "exact", "city", REASON), who).toBe("refused")
      expect(await staffListings(app, actor), who).toBeNull()
    }
    // A factor not registered with a set-up code does not count either (it replaces the editor's own factor).
    const unregistered = await session(EDITOR, { registered: false })
    expect(await changeStatus(app, unregistered, D(1), "published", REASON)).toBe("refused")
    editor = await session(EDITOR) // registered again for the tests below
    expect(await statusOf(D(1))).toBe("published")
    // The public role runs none of it, and the app role writes and reads no listing table directly.
    await expect(
      db.asPublic(
        "select public.change_listing_status($1, $2, $3, 'published', 'suppressed', $4)",
        [editor.userId, editor.sessionToken, D(1), REASON],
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
        changeStatus(app, editor, D(9), "published", REASON),
        changeStatus(app, second, D(9), "published", "Duplicate of another listing"),
      ])
      expect(outcomes.sort()).toEqual(["conflict", "done"])
      expect((await events(D(9))).length).toBe(before + 1)
    } finally {
      await setStatus(D(9), "published")
    }
  })

  it("changing the precision to city takes the stored point out of every public answer and out of the ranking", async () => {
    const [stored] = await db.asAdmin<{ lng: number; lat: number }>(
      `select extensions.st_x(location::extensions.geometry) as lng, extensions.st_y(location::extensions.geometry) as lat
       from public.shops where id = $1`,
      [D(1)],
    )
    /** Where the text has the stored point: a longitude then its latitude, compared by value (another shop may share one). */
    const pointIn = (text: string) => {
      const numbers = [...text.matchAll(/-?\d+\.\d+/g)].map((match) => Number(match[0]))
      const at = (n: number | undefined, value: number) =>
        n !== undefined && Math.abs(n - value) < 1e-9
      return numbers.flatMap((n, i) =>
        at(n, stored!.lng) && at(numbers[i + 1], stored!.lat) ? [[n, numbers[i + 1]]] : [],
      )
    }
    const answers = async () =>
      JSON.stringify([
        await db.asPublic("select * from public.search_shops('ghent', 50, null)"),
        await db.asPublic("select * from public.public_shops where id = $1", [D(1)]),
        await searchShops({ place: "ghent", radiusKm: null, sort: "relevance", pageSize: 50 }),
        await searchShops({
          radiusKm: null,
          sort: "name",
          pageSize: 50,
          bbox: [3.65, 51.0, 3.8, 51.1],
        }),
      ])
    const distance = async (id: string) =>
      (
        await db.asPublic<{ distance_m: number }>(
          "select distance_m from public.search_shops('ghent', 50, null) where id = $1",
          [id],
        )
      )[0]!.distance_m
    expect(pointIn(await answers()).length).toBeGreaterThan(0) // exact: its published point is its marker
    try {
      expect(await setPrecision(app, editor, D(1), "exact", "city", REASON)).toBe("done")
      expect(pointIn(await answers())).toEqual([])
      // City level in Ghent: the place's expected distance, as for D10, never one measured from the stored point.
      expect(await distance(D(1))).toBe(await distance(D(10)))
      expect(await setPrecision(app, editor, D(1), "exact", "hidden", REASON)).toBe("conflict") // it is city now
    } finally {
      await db.asAdmin("update public.shops set location_precision = 'exact' where id = $1", [D(1)])
    }
  })

  it("lists every listing for staff with its status reason and date, never a point", async () => {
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
