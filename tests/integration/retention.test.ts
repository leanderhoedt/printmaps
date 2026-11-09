import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { FakeTransport } from "../../lib/mail/transport"
import { purge } from "../../lib/retention"
import { testDb } from "../support/db"

// Ticket 61 (FR-051, TEST-SEAMS S9, spec §8 scenario 14): the retention job with an injected clock. For every data
// class, a row made for this file survives at its period − 1 s and is gone at its period + 1 s; a second run changes
// nothing; an inactive account is noticed, then forgotten (unless it is active again), its audit trail kept under one
// pseudonym; an operator's name can be forgotten too; the log holds counts only. Rows are dated in the past, so every
// clock used here is earlier than now, as the database requires.
const db = testDb()
const run = `t61-${Date.now()}`
const T = "2026-01-01T00:00:00Z" // the instant each test row is dated
const SHOP_PLACE = "a0000000-0000-4000-8000-000000000001" // Ghent
const HOUR = 3_600
const DAY = 86_400
const at = (iso: string, seconds: number) => new Date(Date.parse(iso) + seconds * 1000)
const transport = new FakeTransport()
const job = (clock: Date) =>
  purge({ db: db.pools.app, transport, signInUrl: "http://localhost:3100/login" }, clock)
const exists = async (sql: string, values: unknown[]) => (await db.asAdmin(sql, values)).length > 0
const hex = (n: number) => n.toString(16).padStart(64, "0")
const made: string[] = [] // accounts to remove afterwards
const account = async (name: string, verified = true, created = T) => {
  const [row] = await db.asAdmin<{ id: string }>(
    `insert into auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
     values (gen_random_uuid(), $1, $2, $3, $4, $4) returning id`,
    [name, `${name}-${run}@retention.example.test`, verified, created],
  )
  made.push(row!.id)
  return row!.id
}
const session = (user: string, created: string, expires: string) =>
  db.asAdmin<{ id: string }>(
    `insert into auth.session (id, "expiresAt", token, "createdAt", "updatedAt", "ipAddress", "userAgent", "userId")
     values (gen_random_uuid(), $1, $2, $3, $3, '198.51.100.7', 'test', $4) returning id`,
    [expires, `${run}-${Math.random()}`, created, user],
  )
const nomination = (status: "rejected" | "approved", decided: string, liveNotice: string | null) =>
  db.asAdmin<{ id: string }>(
    `with s as (
       insert into public.submissions (shop_name, name_key, place_id, website, status, decided_at, decided_by,
                                       decision_reason, live_notice_at)
       values ($1, $1, $2, 'https://example.com', $3, $4, $5, 'Decided', $6) returning id)
     insert into public.consents (submission_id, purpose, email)
     select id, 'nomination_updates', $7 from s returning submission_id as id`,
    [
      `${run} ${status} ${Math.random()}`,
      SHOP_PLACE,
      status,
      decided,
      editor,
      liveNotice,
      `v-${run}@retention.example.test`,
    ],
  )
let editor = ""

beforeAll(async () => {
  editor = await account("editor")
})
afterAll(async () => {
  await db.asAdmin("delete from public.shops where slug like $1", [`${run}%`])
  await db.asAdmin("delete from public.submissions where shop_name like $1", [`${run}%`])
  await db.asAdmin(`delete from auth."user" where id = any($1::uuid[])`, [made])
  await db.end()
})

describe("retention purge (S9)", () => {
  it("removes abuse fingerprints once the rate-limit hour has passed", async () => {
    const key = hex(Date.now())
    for (const table of ["sign_in_requests", "nomination_requests"])
      await db.asAdmin(`insert into public.${table} (key_hash, requested_at) values ($1, $2)`, [
        key,
        T,
      ])
    const kept =
      "select 1 from public.sign_in_requests where key_hash = $1 union all select 1 from public.nomination_requests where key_hash = $1"
    await job(at(T, HOUR - 1))
    expect((await db.asAdmin(kept, [key])).length).toBe(2)
    await job(at(T, HOUR + 1))
    expect(await db.asAdmin(kept, [key])).toEqual([])
  })

  it("removes sign-in tokens, sessions (with their IP address) and set-up codes once they expire", async () => {
    const user = await account("expiring")
    const [token] = await db.asAdmin<{ id: string }>(
      `insert into auth.verification (id, identifier, value, "expiresAt", "createdAt", "updatedAt")
       values (gen_random_uuid(), $1, 'x', $2, $2, $2) returning id`,
      [`${run}-token`, T],
    )
    const [old] = await session(user, "2025-12-25T00:00:00Z", T)
    await db.asAdmin(
      `insert into public.staff_enrolment_codes (user_id, code_hash, expires_at, created_by) values ($1, $2, $3, 'test')`,
      [user, hex(7), T],
    )
    await job(at(T, -1))
    expect(await exists(`select 1 from auth.verification where id = $1`, [token!.id])).toBe(true)
    expect(await exists(`select 1 from auth.session where id = $1`, [old!.id])).toBe(true)
    expect(
      await exists(`select 1 from public.staff_enrolment_codes where user_id = $1`, [user]),
    ).toBe(true)
    await job(at(T, 1))
    expect(await exists(`select 1 from auth.verification where id = $1`, [token!.id])).toBe(false)
    expect(await exists(`select 1 from auth.session where id = $1`, [old!.id])).toBe(false)
    expect(
      await exists(
        `select 1 from auth.session where "ipAddress" = '198.51.100.7' and "userId" = $1`,
        [user],
      ),
    ).toBe(false)
    expect(
      await exists(`select 1 from public.staff_enrolment_codes where user_id = $1`, [user]),
    ).toBe(false)
  })

  it("forgets an account never confirmed, 24 hours after it was made", async () => {
    const user = await account("unconfirmed", false)
    await job(at(T, DAY - 1))
    expect(await exists(`select 1 from auth."user" where id = $1`, [user])).toBe(true)
    await job(at(T, DAY + 1))
    expect(await exists(`select 1 from auth."user" where id = $1`, [user])).toBe(false)
  })

  it("keeps a nomination's update address until 30 days after the visitor heard back, and a rejection 180 days", async () => {
    const consent = "select 1 from public.consents where submission_id = $1"
    // Rejected: the notice goes at the decision.
    const [rejected] = await nomination("rejected", T, null)
    await job(at(T, 30 * DAY - 1))
    expect(await exists(consent, [rejected!.id])).toBe(true)
    await job(at(T, 30 * DAY + 1))
    expect(await exists(consent, [rejected!.id])).toBe(false)
    // Approved: the "now listed" notice, 40 days after the decision here, starts the 30 days.
    const [listed] = await nomination("approved", T, at(T, 40 * DAY).toISOString())
    await job(at(T, 70 * DAY - 1))
    expect(await exists(consent, [listed!.id])).toBe(true)
    await job(at(T, 70 * DAY + 1))
    expect(await exists(consent, [listed!.id])).toBe(false)
    // Approved but never published: the address goes when a nomination would, 180 days after the decision.
    const [unpublished] = await nomination("approved", T, null)
    await job(at(T, 180 * DAY - 1))
    expect(await exists(consent, [unpublished!.id])).toBe(true)
    await job(at(T, 180 * DAY + 1))
    expect(await exists(consent, [unpublished!.id])).toBe(false)
    // The rejected nomination itself goes 180 days after the decision; the approved ones stay.
    expect(await exists("select 1 from public.submissions where id = $1", [rejected!.id])).toBe(
      false,
    )
    expect(await exists("select 1 from public.submissions where id = $1", [listed!.id])).toBe(true)
  })

  it("forgets a removal requester's address 30 days after the last notice", async () => {
    const [report] = await db.asAdmin<{ id: string }>(
      `insert into public.reports (shop_id, kind, details, requester_email, due_on, status, decided_at, decided_by,
                                   decision_reason, notice_at)
       values ('d0000000-0000-4000-8000-000000000002', 'removal_privacy', 'Please remove my name from this.', $1,
               '2026-02-01', 'rejected', $2, $3, 'Business data only', $4) returning id`,
      [`person-${run}@retention.example.test`, T, editor, at(T, 10 * DAY)],
    )
    const kept = "select 1 from public.reports where id = $1 and requester_email is not null"
    // The resend on day 10 is the last notice: 30 days from then, not from the decision.
    await job(at(T, 40 * DAY - 1))
    expect(await exists(kept, [report!.id])).toBe(true)
    await job(at(T, 40 * DAY + 1))
    expect(await exists(kept, [report!.id])).toBe(false)
    expect(
      await exists("select 1 from public.reports where id = $1 and status = 'rejected'", [
        report!.id,
      ]),
    ).toBe(true)
    await db.asAdmin("delete from public.reports where id = $1", [report!.id])
  })

  it("forgets a claim's evidence notes 90 days after the decision, keeping the decision", async () => {
    const claimant = await account("claimant")
    const [claim] = await db.asAdmin<{ id: string }>(
      `insert into public.claims (shop_id, user_id, status, role, other_evidence, notes, decided_at, decided_by,
                                  decision_reason)
       values ('d0000000-0000-4000-8000-000000000003', $1, 'rejected', 'owner', true, 'I am on the registry extract', $2,
               $3, 'No evidence') returning id`,
      [claimant, T, editor],
    )
    const notes = "select 1 from public.claims where id = $1 and notes is not null"
    await job(at(T, 90 * DAY - 1))
    expect(await exists(notes, [claim!.id])).toBe(true)
    await job(at(T, 90 * DAY + 1))
    expect(await exists(notes, [claim!.id])).toBe(false)
    expect(await exists("select 1 from public.claims where id = $1", [claim!.id])).toBe(true)
  })

  it("notices an owner after 23 months without activity, and forgets the account 30 days later", async () => {
    const ACTIVE = "2024-09-01T00:00:00Z"
    const owner = await account("inactive", true, ACTIVE)
    const staff = await account("inactive-staff", true, ACTIVE)
    await db.asAdmin(
      "insert into public.role_assignments (user_id, role, granted_by) values ($1, 'editor', 'test')",
      [staff],
    )
    for (const user of [owner, staff])
      await db.asAdmin(
        `insert into public.account_activity (user_id, active_at) values ($1, $2)
         on conflict (user_id) do update set active_at = excluded.active_at, notice_sent_at = null`,
        [user, ACTIVE],
      )
    const [listing] = await db.asAdmin<{ id: string }>(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo, claim_status, claimed_at)
       values ($1, 'Demo Retention Shop', $2, 'city', 'published', true, 'approved', '2024-09-01') returning id`,
      [`${run}-shop`, SHOP_PLACE],
    )
    await db.asAdmin(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
      [listing!.id, owner],
    )
    const marked = await db.asAdmin<{ id: number }>(
      `insert into public.audit_events (actor, action, subject_user, details) values
         ($1, 'listing.owner_confirmed', null, jsonb_build_object('shop', $2::text)),
         ('test', 'claim.ownership_transferred', $1::uuid, jsonb_build_object('to', $1::text))
       returning id`,
      [owner, listing!.id],
    )
    const [{ due }] = (await db.asAdmin<{ due: string }>(
      "select ($1::timestamptz + interval '23 months')::text as due",
      [ACTIVE],
    )) as [{ due: string }]
    const before = transport.sent.length
    await job(at(due, -1))
    expect(transport.sent.length).toBe(before) // not yet
    const { counts } = await job(at(due, 1))
    expect(counts.inactivity_notices).toBeGreaterThanOrEqual(1)
    const sent = transport.sent.slice(before)
    expect(sent.map((m) => m.to)).toContain(`inactive-${run}@retention.example.test`)
    expect(sent.map((m) => m.to)).not.toContain(`inactive-staff-${run}@retention.example.test`) // staff never
    expect(sent.find((m) => m.to.startsWith("inactive-"))!.text).toContain(
      "http://localhost:3100/login",
    )
    // The notice is dated by the database (now), never by the caller's clock; date it back to test the 30 days.
    const [{ noticed }] = (await db.asAdmin<{ noticed: string }>(
      "select (notice_sent_at > now() - interval '1 minute')::text as noticed from public.account_activity where user_id = $1",
      [owner],
    )) as [{ noticed: string }]
    expect(noticed).toBe("true")
    const NOTICE = "2026-08-01T00:00:00Z"
    await db.asAdmin("update public.account_activity set notice_sent_at = $2 where user_id = $1", [
      owner,
      NOTICE,
    ])
    await job(at(NOTICE, 30 * DAY - 1))
    expect(await exists(`select 1 from auth."user" where id = $1`, [owner])).toBe(true)
    const { released } = await job(at(NOTICE, 30 * DAY + 1))
    expect(await exists(`select 1 from auth."user" where id = $1`, [owner])).toBe(false)
    expect(await exists(`select 1 from auth."user" where id = $1`, [staff])).toBe(true)
    expect(released).toContain(listing!.id) // the route refreshes its pages
    // The membership ended as an editor's ending would: no owner left, so the label went.
    expect(
      await db.asAdmin("select claim_status from public.shops where id = $1", [listing!.id]),
    ).toEqual([{ claim_status: "unclaimed" }])
    // The trail survives under one pseudonym; nothing names the account or its address.
    const trail = await db.asAdmin<{
      actor: string
      subject_user: string | null
      details: unknown
    }>(
      "select actor, subject_user, details from public.audit_events where id = any($1::bigint[]) order by id",
      [marked.map((e) => e.id)],
    )
    const [first, second] = trail
    const pseudonym = first!.actor.replace("forgotten:", "")
    expect(first!.actor).toMatch(/^forgotten:[0-9a-f-]{36}$/)
    expect(second).toEqual({ actor: "test", subject_user: pseudonym, details: { to: pseudonym } }) // one, stable
    expect(
      await db.asAdmin(
        "select 1 from public.audit_events where strpos(actor || coalesce(subject_user::text, '') || details::text, $1) > 0",
        [owner],
      ),
    ).toEqual([])
  })

  it("an account active again after its notice is kept: a refreshed session counts", async () => {
    const owner = await account("returning", true, "2024-08-01T00:00:00Z")
    await db.asAdmin(
      `insert into public.account_activity (user_id, active_at, notice_sent_at) values ($1, '2024-08-01', '2026-08-01')
       on conflict (user_id) do update set active_at = excluded.active_at, notice_sent_at = excluded.notice_sent_at`,
      [owner],
    )
    // Better Auth slides a session forward on use: an update of its expiry, not a new row.
    const [live] = await session(owner, "2026-07-20T00:00:00Z", "2026-07-27T00:00:00Z")
    await db.asAdmin(
      `update auth.session set "expiresAt" = '2026-08-10', "updatedAt" = '2026-08-03' where id = $1`,
      [live!.id],
    )
    expect(
      await db.asAdmin(
        "select active_at::date::text as d, notice_sent_at from public.account_activity where user_id = $1",
        [owner],
      ),
    ).toEqual([{ d: "2026-08-03", notice_sent_at: null }])
    await job(at("2026-08-01T00:00:00Z", 30 * DAY + 1))
    expect(await exists(`select 1 from auth."user" where id = $1`, [owner])).toBe(true)
  })

  it("forgets a departed operator's name in the audit trail and the issuer columns", async () => {
    const operator = `Operator ${run}`
    const user = await account("granted")
    await db.asAdmin("select set_config('app.actor', $1, false)", [operator])
    await db.asAdmin(
      "insert into public.role_assignments (user_id, role, granted_by) values ($1, 'editor', $2)",
      [user, operator],
    )
    await db.asAdmin("update public.role_assignments set role = 'admin' where user_id = $1", [user]) // audits "before"
    await db.asAdmin("select set_config('app.actor', '', false)")
    const changed = Number(
      (await db.asAdmin<{ n: string }>("select public.forget_actor($1) as n", [operator]))[0]!.n,
    )
    expect(changed).toBeGreaterThanOrEqual(3)
    expect(
      await db.asAdmin(
        `select 1 from public.audit_events where strpos(actor || details::text, $1) > 0
         union all select 1 from public.role_assignments where granted_by = $1`,
        [operator],
      ),
    ).toEqual([])
    for (const label of ["public", "seed", "operator", "", editor, "postgres", "atlas_operator"])
      await expect(
        db.asAdmin("select public.forget_actor($1)", [label]),
        label,
      ).rejects.toMatchObject({
        code: "22023",
      })
    await db.asAdmin("delete from public.role_assignments where user_id = $1", [user])
  })

  it("a second run at the same clock changes nothing, and the log holds counts only", async () => {
    const clock = at(T, 200 * DAY)
    await job(clock)
    const log = vi.spyOn(console, "info").mockImplementation(() => {})
    const { counts } = await job(clock)
    expect(Object.values(counts).every((n) => n === 0)).toBe(true)
    const [line] = log.mock.calls
    log.mockRestore()
    expect(line![0]).toBe("retention_purge")
    const logged = JSON.parse(line![1] as string) as Record<string, unknown>
    expect(Object.values(logged).every((v) => typeof v === "number")).toBe(true)
    expect(line!.join(" ")).not.toMatch(/@|[0-9a-f]{8}-[0-9a-f]{4}/)
  })

  it("refuses a clock later than now, and no other role can run it", async () => {
    await expect(job(new Date(Date.now() + 3_600_000))).rejects.toMatchObject({ code: "22023" })
    await expect(
      db.asApp("select public.retention_noticed(gen_random_uuid(), now() + interval '1 day')"),
    ).rejects.toMatchObject({ code: "22023" })
    for (const sql of [
      "select * from public.retention_purge(now())",
      "select * from public.retention_notices(now())",
      "select public.forget_account(gen_random_uuid())",
      "select public.forget_actor('someone')",
    ])
      await expect(db.asPublic(sql), sql).rejects.toMatchObject({ code: "42501" })
    for (const sql of [
      "select public.forget_account(gen_random_uuid())",
      "select public.forget_actor('someone')",
    ])
      await expect(db.asApp(sql), sql).rejects.toMatchObject({ code: "42501" })
    await expect(db.asApp("update public.claims set notes = null")).rejects.toMatchObject({
      code: "42501",
    })
  })
})
