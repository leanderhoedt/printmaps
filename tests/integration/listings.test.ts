import pg from "pg"
import postgres from "postgres"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { NO_FACETS } from "../../lib/discovery/query"
import { searchShops } from "../../lib/discovery/search"
import { landingFacts } from "../../lib/landing"
import { changeStatus, setPrecision, staffListings, type Actor } from "../../lib/listings"
import { hasPublishedShop, publishedCountsByPlace } from "../../lib/place-pages"
import { publishedSlugs } from "../../lib/shops/sitemap"
import { STAGING_TEST_SOURCE } from "../../lib/staging-test"
import { setPublication } from "../../scripts/countries"
import { testDb } from "../support/db"
import { isPublishedSlug } from "../support/listing-status"
import {
  removeStaffAccounts,
  runPrefix,
  staffAccount,
  staffSession,
} from "../support/staff-session"

// Ticket 25 (FR-019, FR-034, FR-035, FR-048, FR-049, FR-053; TEST-SEAMS S2, S4): editors publish, suppress and restore
// listings and change their precision through lib/listings and the functions of migration 0009. Only staff holding a
// live session token, from the last 12 hours, stepped up with a registered factor, may; each change applies once, from
// the state the editor saw, with its audit event; a suppressed listing answers exactly as one that never existed.
const db = testDb()
const app = db.pools.app
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
// This file's own editor and a stranger without a role (staffAccount, beforeAll), under a run of its own.
const PREFIX = runPrefix("t25")
let EDITOR = ""
let STRANGER = ""
const REASON = "Checked against the shop's own website"

const session = (userId: string, options?: Parameters<typeof staffSession>[3]) =>
  staffSession(db, PREFIX, userId, options)
let editor: Actor
beforeAll(async () => {
  editor = await staffAccount(db, PREFIX)
  EDITOR = editor.userId
  STRANGER = (await staffAccount(db, PREFIX, null)).userId
})
afterAll(async () => {
  await removeStaffAccounts(db) // their sessions, step-ups and factors go with them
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
    // A factor not registered with a set-up code does not count either (the file's editor's factor, unregistered).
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
    // Closed and merged ones too, with when they closed (ticket 31).
    expect(listings.map((l) => l.id)).toEqual(expect.arrayContaining([D(16), D(20)]))
    expect(Object.keys(listings[0]!).sort()).toEqual([
      "archivedAt",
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

// Geo-expansion ticket 01 (ADR-0012 §2, D-084 §2): a listing publishes, or is restored, only as its country's
// publication authorization allows. `closed` (every new row) refuses all; `test` (local, CI or a named non-production
// database) only labelled synthetic listings: demo, or on a fixture-gazetteer or staging-test place; `public` only
// genuine ones. The operator sets it (`pnpm countries`, scripts/countries.ts); a change publishes no draft, is audited,
// and is refused while a published listing there would not be allowed. XT is a fixture country (a user-assigned code).
describe("publication authorization by country (ADR-0012 §2)", () => {
  const operator = postgres(process.env.DATABASE_URL_OPERATOR!, { max: 1, onnotice: () => {} })
  const FIXTURE_SOURCE = "b0000000-0000-4000-8000-000000000002"
  const TEST_SOURCE = "f0000000-0000-4000-8000-0000000000a1" // a source no guard knows: its places are "genuine"
  const S = (n: number) => `f0000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`
  const [GENUINE, DEMO, ON_FIXTURE, ON_STAGING, GENUINE_2, DEMO_2] = [1, 2, 3, 4, 5, 6].map(S)
  let stagingSourceMade = false

  beforeAll(async () => {
    await db.asAdmin(
      `insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, address_format)
       values ('XT', 'Testland', 'format', '^[0-9]{4}$', '995', '{place} · {country}')`,
    )
    await db.asAdmin(
      `insert into public.sources (id, source_type, name, license, attribution)
       values ($1, 'other', 'Ticket 01 test places (labelled, local only)', 'Synthetic test data', 'Tests')`,
      [TEST_SOURCE],
    )
    stagingSourceMade = !!(
      await db.asAdmin(
        `insert into public.sources (id, source_type, name, license, attribution)
         values ($1, 'other', 'Staging test data', 'Synthetic test data', 'Tests') on conflict (id) do nothing
         returning id`,
        [STAGING_TEST_SOURCE],
      )
    ).length
    await db.asAdmin(
      `insert into public.places (slug, country, municipality, name_en, name_nl, reference_point, land_area_km2,
                                  source_id)
       values ('tap-xt-genuine', 'XT', 'Xt', 'Xt Genuine', 'Xt', 'SRID=4326;POINT(-40 10)', 10, $1),
              ('tap-xt-fixture', 'XT', 'Xt', 'Xt Fixture', 'Xt', 'SRID=4326;POINT(-40 11)', 10, $2),
              ('tap-xt-staging', 'XT', 'Xt', 'Xt Staging', 'Xt', 'SRID=4326;POINT(-40 12)', 10, $3)`,
      [TEST_SOURCE, FIXTURE_SOURCE, STAGING_TEST_SOURCE],
    )
    await db.asAdmin(
      `insert into public.shops (id, slug, name, place_id, location_precision, is_demo)
       select x.id::uuid, x.slug, x.slug, p.id, 'city', x.demo
       from (values ($1, 'tap-xt-genuine', 'tap-xt-genuine', false), ($2, 'tap-xt-demo', 'tap-xt-genuine', true),
                    ($3, 'tap-xt-on-fixture', 'tap-xt-fixture', false), ($4, 'tap-xt-on-staging', 'tap-xt-staging', false),
                    ($5, 'tap-xt-genuine-2', 'tap-xt-genuine', false), ($6, 'tap-xt-demo-2', 'tap-xt-genuine', true))
            x (id, slug, place, demo)
       join public.places p on p.slug = x.place`,
      [GENUINE, DEMO, ON_FIXTURE, ON_STAGING, GENUINE_2, DEMO_2],
    )
  })
  afterAll(async () => {
    await db.asAdmin("delete from public.shops where slug like 'tap-xt-%'")
    await db.asAdmin("delete from public.places where slug like 'tap-xt-%'")
    await db.asAdmin("delete from public.sources where id = $1", [TEST_SOURCE])
    if (stagingSourceMade)
      await db.asAdmin("delete from public.sources where id = $1", [STAGING_TEST_SOURCE])
    await db.asAdmin("delete from public.countries where code = 'XT'")
    await operator.end()
  })

  const statuses = async () =>
    Object.fromEntries(
      (
        await db.asAdmin<{ id: string; s: string }>(
          "select id, listing_status as s from public.shops where slug like 'tap-xt-%'",
        )
      ).map((r) => [r.id, r.s]),
    )
  // What the public sees of XT: the published projection, and the same listings in the API's search (search_shops),
  // the sitemap and the place pages' counts; the landing counts the published Belgian listings, whatever XT's
  // publication (FR-001, FR-003, FR-039, FR-042, FR-046: counts and lists come from published listings only).
  const publicXt = async () => {
    const shown = await db.asPublic<{ id: string; slug: string; place_slug: string }>(
      "select id, slug, place_slug from public.public_shops where country = 'XT' order by id",
    )
    const ids = shown.map((r) => r.id)
    expect((await searched("ghent")).filter((id) => id.startsWith("f0000000-")).sort()).toEqual(ids)
    expect((await publishedSlugs()).filter((slug) => slug.startsWith("tap-xt-")).sort()).toEqual(
      shown.map((r) => r.slug).sort(),
    )
    const counts = await publishedCountsByPlace()
    for (const place of ["tap-xt-genuine", "tap-xt-fixture", "tap-xt-staging"]) {
      const listed = shown.filter((r) => r.place_slug === place).length
      expect(counts.get(place) ?? 0, place).toBe(listed)
      expect(await hasPublishedShop(place), place).toBe(listed > 0)
    }
    const [be] = await db.asAdmin<{ n: number }>(
      `select count(*)::int as n from public.shops s join public.places p on p.id = s.place_id
       where s.listing_status = 'published' and p.country = 'BE'`,
    )
    expect((await landingFacts(NO_FACETS)).total).toBe(be!.n)
    return ids
  }
  const publish = (shop: string, seen: "draft" | "suppressed" = "draft") =>
    changeStatus(app, editor, shop, seen, REASON)
  const suppress = (shop: string) => changeStatus(app, editor, shop, "published", REASON)
  const set = (value: "closed" | "test" | "public") =>
    setPublication(operator, "XT", value, "t-geo01-operator")

  it("closed, the default: nothing publishes, and the refusal is audited", async () => {
    expect(
      (
        await db.asPublic<{ p: string }>(
          "select publication as p from public.countries where code = 'XT'",
        )
      )[0]!.p,
    ).toBe("closed")
    for (const shop of [GENUINE, DEMO, ON_FIXTURE])
      expect(await publish(shop), shop).toBe("publication")
    expect((await events(GENUINE)).at(-1)).toMatchObject({
      action: "listing.publication_held",
      details: { country: "XT", publication: "closed" },
    })
    expect(Object.values(await statuses())).toEqual(Array(6).fill("draft"))
  })

  it("test: only labelled synthetic listings publish; the change itself publishes nothing and is audited", async () => {
    const before = await statuses()
    await set("test")
    expect(await statuses()).toEqual(before)
    expect(await publicXt()).toEqual([])
    const [event] = await db.asAdmin<{
      actor: string
      details: Record<string, string>
      db_role: string
    }>(
      `select actor, details, db_role from public.audit_events where action = 'country.publication_changed'
       and details->>'country' = 'XT' order by id desc limit 1`,
    )
    // The writer is the operator's role (0001: db_role), not the trigger's owner.
    expect(event).toEqual({
      actor: "t-geo01-operator",
      details: { country: "XT", from: "closed", to: "test" },
      db_role: "atlas_operator",
    })
    expect(
      (
        await db.asAdmin<{ on: string }>(
          "select publication_set_on::text as on from public.countries where code = 'XT'",
        )
      )[0]!.on,
    ).toBe((await db.asAdmin<{ d: string }>("select current_date::text as d"))[0]!.d)
    expect(await publish(DEMO)).toBe("done")
    expect(await publish(ON_FIXTURE)).toBe("done")
    expect(await publish(ON_STAGING)).toBe("done")
    expect(await publish(GENUINE)).toBe("publication")
    expect(await publicXt()).toEqual([DEMO, ON_FIXTURE, ON_STAGING].sort())
  })

  it("public: refused while synthetic listings are published there; then only genuine listings publish", async () => {
    await expect(set("public")).rejects.toThrow(
      /XT has 3 published listings that public would not allow/,
    )
    for (const shop of [DEMO, ON_FIXTURE, ON_STAGING]) expect(await suppress(shop)).toBe("done")
    const before = await statuses()
    await set("public")
    expect(await statuses()).toEqual(before) // no draft changed
    expect(await publish(GENUINE)).toBe("done")
    expect(await publish(DEMO_2)).toBe("publication")
    expect(await publish(DEMO, "suppressed")).toBe("publication") // a restore is checked too
    expect(await publicXt()).toEqual([GENUINE])
    expect((await statuses())[GENUINE_2]).toBe("draft")
  })

  it("lowering: refused while the country has published listings; once suppressed, closed refuses every restore", async () => {
    await expect(set("closed")).rejects.toThrow(
      /XT has 1 published listing that closed would not allow/,
    )
    await expect(set("test")).rejects.toThrow(
      /XT has 1 published listing that test would not allow/,
    )
    expect(await suppress(GENUINE)).toBe("done")
    await set("closed")
    expect(await publish(GENUINE, "suppressed")).toBe("publication")
    expect(await publicXt()).toEqual([])
  })

  it("answers publication only for a change that would publish: a stale, impossible or closed-listing change answers as before", async () => {
    // XT is closed now, GENUINE suppressed.
    expect(await publish(GENUINE, "draft")).toBe("conflict") // stale: the editor saw a draft
    await expect(
      db.asApp("select public.change_listing_status($1, $2, $3, 'published', 'published', $4)", [
        editor.userId,
        editor.sessionToken,
        GENUINE,
        REASON,
      ]),
    ).rejects.toMatchObject({ code: "22023" }) // no such change
    // A closed listing (ticket 31) restored from a suppression returns to closed: nothing is published, so it is allowed.
    const CLOSED = S(7)
    await db.asAdmin(
      `insert into public.shops (id, slug, name, place_id, location_precision, listing_status, archived_at)
       select $1, 'tap-xt-closed', 'tap-xt-closed', id, 'city', 'suppressed', now()
       from public.places where slug = 'tap-xt-genuine'`,
      [CLOSED],
    )
    expect(await publish(CLOSED, "suppressed")).toBe("done")
    expect((await statuses())[CLOSED]).toBe("archived")
    // A refused publication takes no catalogue number.
    const [{ last }] = await db.asAdmin<{ last: number }>(
      "select last_value::int as last from public.shops_catalogue_number_seq",
    )
    expect(await publish(GENUINE_2)).toBe("publication")
    expect(
      (
        await db.asAdmin<{ last: number }>(
          "select last_value::int as last from public.shops_catalogue_number_seq",
        )
      )[0]!.last,
    ).toBe(last)
  })

  it("a publication and a change of publication are decided one after the other, never both", async () => {
    const connect = async (url: string | undefined) => {
      const client = new pg.Client({ connectionString: url })
      await client.connect()
      return client
    }
    const [appClient, operatorClient] = await Promise.all([
      connect(process.env.DATABASE_URL_APP),
      connect(process.env.DATABASE_URL_OPERATOR),
    ])
    const pending = async (p: Promise<unknown>) =>
      Promise.race([
        p.then(
          () => "settled",
          () => "settled",
        ),
        new Promise((r) => setTimeout(() => r("waiting"), 500)),
      ])
    const lower = () =>
      operatorClient
        .query("begin")
        .then(() => operatorClient.query("select set_config('app.actor', 't-geo01-race', true)"))
        .then(() =>
          operatorClient.query(
            "update public.countries set publication = 'closed' where code = 'XT'",
          ),
        )
    const publishIn = (seen: string) =>
      appClient
        .query("begin")
        .then(() =>
          appClient.query<{ outcome: string }>(
            "select public.change_listing_status($1, $2, $3, $4, 'published', $5) as outcome",
            [editor.userId, editor.sessionToken, GENUINE_2, seen, REASON],
          ),
        )
    try {
      await set("public")
      // 1. A publication in flight: the lowering waits for it, then counts it and is refused.
      expect((await publishIn("draft")).rows[0]!.outcome).toBe("done")
      const lowering = lower()
      expect(await pending(lowering)).toBe("waiting")
      await appClient.query("commit")
      await expect(lowering).rejects.toThrow(
        /XT has 1 published listing that closed would not allow/,
      )
      await operatorClient.query("rollback")
      expect((await statuses())[GENUINE_2]).toBe("published")
      // 2. A lowering in flight: the publication waits for it, then reads closed and is refused.
      expect(await suppress(GENUINE_2)).toBe("done")
      await lower()
      const publishing = publishIn("suppressed")
      expect(await pending(publishing)).toBe("waiting")
      await operatorClient.query("commit")
      expect((await publishing).rows[0]!.outcome).toBe("publication")
      await appClient.query("commit")
      expect((await statuses())[GENUINE_2]).toBe("suppressed")
      expect(
        (
          await db.asAdmin<{ p: string }>(
            "select publication as p from public.countries where code = 'XT'",
          )
        )[0]!.p,
      ).toBe("closed")
    } finally {
      await Promise.all([appClient.end(), operatorClient.end()])
    }
  })

  it("the landing counts the published Belgian listings: a publication there moves it by one, a draft never", async () => {
    // BE is `test` locally (pnpm db:reset), so its labelled demo draft D17 publishes.
    const publishedBe = async () =>
      (
        await db.asAdmin<{ n: number }>(
          `select count(*)::int as n from public.shops s join public.places p on p.id = s.place_id
           where s.listing_status = 'published' and p.country = 'BE'`,
        )
      )[0]!.n
    const before = (await landingFacts(NO_FACETS)).total
    expect(before).toBe(await publishedBe())
    try {
      expect(await changeStatus(app, editor, D(17), "draft", REASON)).toBe("done")
      expect((await landingFacts(NO_FACETS)).total).toBe(before + 1)
      expect((await landingFacts(NO_FACETS)).total).toBe(await publishedBe())
    } finally {
      await setStatus(D(17), "draft")
      await db.asAdmin("update public.shops set catalogue_number = null where id = $1", [D(17)])
    }
    expect((await landingFacts(NO_FACETS)).total).toBe(before)
  })

  it("only the operator changes it: no app role writes a country", async () => {
    for (const pool of [db.pools.app, db.pools.public])
      await expect(
        pool.query("update public.countries set publication = 'public' where code = 'XT'"),
      ).rejects.toMatchObject({
        code: "42501",
      })
    await expect(
      operator`update public.countries set postal_check = 'none', postal_pattern = null where code = 'XT'`,
    ).rejects.toMatchObject({ code: "42501" })
  })
})
