import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { isActivity, recordEvent, staffActivity } from "../../lib/activity"
import type { Account } from "../../lib/claims"
import { testDb } from "../support/db"
import { staffSession } from "../support/staff-session"

// Ticket 44 (FR-033, FR-012; TEST-SEAMS S9): activity is stored as daily aggregate counts and nothing else. The table
// has no column for a person, a query, a place or a session; anything off the event list is dropped, in the app and in
// the database; only staff with a live, stepped-up session read the counts; the app role writes and reads the table
// only through the functions. Counts are shared with the other suites, so each test reads its own difference.
const db = testDb()
const app = db.pools.app
const EDITOR = "c0000000-0000-4000-8000-000000000002"
const STRANGER = "c0000000-0000-4000-8000-000000000005"
let editor: Account
beforeAll(async () => {
  editor = await staffSession(db, "t44", EDITOR)
})
afterAll(async () => {
  await db.asAdmin("delete from auth.session where token like $1", ["t44-%"])
  await db.asAdmin("delete from public.staff_factors where user_id in ($1, $2)", [EDITOR, STRANGER])
  await db.end()
})

const today = (event: string, dimension: string) =>
  db
    .asAdmin<{ count: number }>(
      `select coalesce(sum(count), 0)::int as count from public.activity_counts
       where day = (now() at time zone 'utc')::date and event = $1 and dimension = $2`,
      [event, dimension],
    )
    .then((rows) => rows[0]!.count)

describe("activity (S9)", () => {
  it("the table holds a day, an event, a dimension and a count, and no other column", async () => {
    const columns = await db.asAdmin<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'activity_counts' order by column_name`,
    )
    expect(columns.map((c) => c.column_name)).toEqual(["count", "day", "dimension", "event"])
  })

  it("adds to today's count, once per event", async () => {
    const before = await today("profile_opened", "search")
    await recordEvent(app, "profile_opened", "search")
    await recordEvent(app, "profile_opened", "search")
    expect(await today("profile_opened", "search")).toBe(before + 2)
  })

  it("drops a raw query, a place or coordinates, in the app and in the database", async () => {
    expect(isActivity("search_performed", "ghent")).toBe(false)
    expect(isActivity("search_performed", "51.05,3.72")).toBe(false)
    expect(isActivity("visitor_seen", "")).toBe(false)
    const before = await db.asAdmin<{ n: number }>(
      "select count(*)::int as n from public.activity_counts",
    )
    // Past the type check (a caller's mistake), the app drops it…
    await recordEvent(app, "search_performed", "printing in ghent" as never)
    // …and the database refuses it too.
    await expect(
      db.asApp("select public.record_activity('search_performed', 'printing in ghent')"),
    ).rejects.toMatchObject({ code: "22023" })
    expect(
      await db.asAdmin<{ n: number }>("select count(*)::int as n from public.activity_counts"),
    ).toEqual(before)
  })

  it("only staff with a stepped-up session read the counts; the app role reaches the table only through the functions", async () => {
    await recordEvent(app, "search_performed", "results")
    const rows = (await staffActivity(app, editor, 1))!
    expect(rows.some((r) => r.event === "search_performed" && r.dimension === "results")).toBe(true)
    const stranger = await staffSession(db, "t44", STRANGER)
    expect(await staffActivity(app, stranger, 7)).toBeNull()
    await expect(db.asApp("select * from public.activity_counts")).rejects.toThrow(
      /permission denied/,
    )
    await expect(
      db.asApp(
        "insert into public.activity_counts (day, event, dimension, count) values (current_date, 'profile_opened', 'search', 1000)",
      ),
    ).rejects.toThrow(/permission denied/)
    await expect(
      db.asPublic("select public.record_activity('profile_opened', 'search')"),
    ).rejects.toThrow(/permission denied/)
  })
})
