import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { FakeTransport } from "../../lib/mail/transport"
import { purge, type RetentionCounts } from "../../lib/retention"
import { testDb } from "../support/db"

// Ticket 61 (FR-051, TEST-SEAMS S9, spec §8 scenario 14): the retention job with an injected clock. For every data
// class, a row made for this file survives at its period − 1 s and is gone at its period + 1 s; a second run changes
// nothing; an inactive account is noticed, then forgotten, its audit trail kept under one pseudonym; the log holds
// counts only. Rows are dated in the past, so every clock used here is earlier than now, as the database requires.
const db = testDb()
const run = `t61-${Date.now()}`
const T = "2026-01-01T00:00:00Z" // the instant each test row is dated
const SHOP_PLACE = "a0000000-0000-4000-8000-000000000001" // Ghent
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
let editor = ""
let submission = ""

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
  it("removes abuse fingerprints 24 hours after they were made", async () => {
    const key = hex(Date.now())
    await db.asAdmin(
      "insert into public.sign_in_requests (key_hash, requested_at) values ($1, $2)",
      [key, T],
    )
    await db.asAdmin(
      "insert into public.nomination_requests (key_hash, requested_at) values ($1, $2)",
      [key, T],
    )
    const kept =
      "select 1 from public.sign_in_requests where key_hash = $1 union all select 1 from public.nomination_requests where key_hash = $1"
    await job(at(T, DAY - 1))
    expect((await db.asAdmin(kept, [key])).length).toBe(2)
    await job(at(T, DAY + 1))
    expect(await db.asAdmin(kept, [key])).toEqual([])
  })

  it("removes sign-in tokens, sessions and set-up codes once they expire", async () => {
    const user = await account("expiring")
    const [token] = await db.asAdmin<{ id: string }>(
      `insert into auth.verification (id, identifier, value, "expiresAt", "createdAt", "updatedAt")
       values (gen_random_uuid(), $1, 'x', $2, $2, $2) returning id`,
      [`${run}-token`, T],
    )
    const [session] = await db.asAdmin<{ id: string }>(
      `insert into auth.session (id, "expiresAt", token, "createdAt", "updatedAt", "ipAddress", "userAgent", "userId")
       values (gen_random_uuid(), $1, $2, $1, $1, '198.51.100.7', 'test', $3) returning id`,
      [T, `${run}-session`, user],
    )
    await db.asAdmin(
      `insert into public.staff_enrolment_codes (user_id, code_hash, expires_at, created_by) values ($1, $2, $3, 'test')`,
      [user, hex(7), T],
    )
    await job(at(T, -1))
    expect(await exists(`select 1 from auth.verification where id = $1`, [token!.id])).toBe(true)
    expect(await exists(`select 1 from auth.session where id = $1`, [session!.id])).toBe(true)
    expect(
      await exists(`select 1 from public.staff_enrolment_codes where user_id = $1`, [user]),
    ).toBe(true)
    await job(at(T, 1))
    expect(await exists(`select 1 from auth.verification where id = $1`, [token!.id])).toBe(false)
    expect(await exists(`select 1 from auth.session where id = $1`, [session!.id])).toBe(false)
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

  it("removes a nomination's update address 30 days after the decision, and the rejected nomination after 180", async () => {
    const [row] = await db.asAdmin<{ id: string }>(
      `insert into public.submissions (shop_name, name_key, place_id, website, status, decided_at, decided_by, decision_reason)
       values ($1, $1, $2, 'https://example.com', 'rejected', $3, $4, 'Not a print shop') returning id`,
      [`${run} Rejected`, SHOP_PLACE, T, editor],
    )
    submission = row!.id
    await db.asAdmin(
      `insert into public.consents (submission_id, purpose, email) values ($1, 'nomination_updates', $2)`,
      [submission, `visitor-${run}@retention.example.test`],
    )
    const consent = "select 1 from public.consents where submission_id = $1"
    await job(at(T, 30 * DAY - 1))
    expect(await exists(consent, [submission])).toBe(true)
    await job(at(T, 30 * DAY + 1))
    expect(await exists(consent, [submission])).toBe(false)
    const kept = "select 1 from public.submissions where id = $1"
    await job(at(T, 180 * DAY - 1))
    expect(await exists(kept, [submission])).toBe(true)
    await job(at(T, 180 * DAY + 1))
    expect(await exists(kept, [submission])).toBe(false)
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

  it("notices an owner after 23 months without signing in, and forgets the account 30 days later", async () => {
    const SIGNED = "2024-09-01T00:00:00Z"
    const owner = await account("inactive", true, SIGNED)
    const staff = await account("inactive-staff", true, SIGNED)
    await db.asAdmin(
      "insert into public.role_assignments (user_id, role, granted_by) values ($1, 'editor', 'test')",
      [staff],
    )
    for (const user of [owner, staff])
      await db.asAdmin(
        `insert into public.account_activity (user_id, signed_in_at) values ($1, $2)
         on conflict (user_id) do update set signed_in_at = excluded.signed_in_at, notice_sent_at = null`,
        [user, SIGNED],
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
      [SIGNED],
    )) as [{ due: string }]
    const before = transport.sent.length
    await job(at(due, -1))
    expect(transport.sent.length).toBe(before) // not yet
    const noticeAt = at(due, 1)
    const counts = await job(noticeAt)
    expect(counts.inactivity_notices).toBeGreaterThanOrEqual(1)
    const sent = transport.sent.slice(before)
    expect(sent.map((m) => m.to)).toContain(`inactive-${run}@retention.example.test`)
    expect(sent.map((m) => m.to)).not.toContain(`inactive-staff-${run}@retention.example.test`) // staff never
    expect(sent.find((m) => m.to.startsWith("inactive-"))!.text).toContain(
      "http://localhost:3100/login",
    )
    await job(at(noticeAt.toISOString(), 30 * DAY - 1))
    expect(await exists(`select 1 from auth."user" where id = $1`, [owner])).toBe(true)
    await job(at(noticeAt.toISOString(), 30 * DAY + 1))
    expect(await exists(`select 1 from auth."user" where id = $1`, [owner])).toBe(false)
    expect(await exists(`select 1 from auth."user" where id = $1`, [staff])).toBe(true)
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
    expect(
      await db.asAdmin("select 1 from public.audit_events where strpos(details::text, $1) > 0", [
        `inactive-${run}`,
      ]),
    ).toEqual([])
  })

  it("a second run at the same clock changes nothing, and the log holds counts only", async () => {
    const clock = at(T, 200 * DAY)
    await job(clock)
    const log = vi.spyOn(console, "info").mockImplementation(() => {})
    const again: RetentionCounts = await job(clock)
    expect(Object.values(again).every((n) => n === 0)).toBe(true)
    const [line] = log.mock.calls
    log.mockRestore()
    expect(line![0]).toBe("retention_purge")
    const logged = JSON.parse(line![1] as string) as Record<string, unknown>
    expect(Object.values(logged).every((v) => typeof v === "number")).toBe(true)
    expect(line!.join(" ")).not.toMatch(/@|[0-9a-f]{8}-[0-9a-f]{4}/)
  })

  it("refuses a clock later than now, and no other role can run it", async () => {
    await expect(job(new Date(Date.now() + 3_600_000))).rejects.toMatchObject({ code: "22023" })
    for (const sql of [
      "select * from public.retention_purge(now())",
      "select * from public.retention_notices(now())",
      "select public.forget_account(gen_random_uuid())",
    ])
      await expect(db.asPublic(sql), sql).rejects.toMatchObject({ code: "42501" })
    await expect(db.asApp("select public.forget_account(gen_random_uuid())")).rejects.toMatchObject(
      {
        code: "42501",
      },
    )
    await expect(db.asApp("update public.claims set notes = null")).rejects.toMatchObject({
      code: "42501",
    })
  })
})
