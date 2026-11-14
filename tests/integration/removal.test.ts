import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { changeStatus, reviewRepublication } from "../../lib/listings"
import { FakeTransport } from "../../lib/mail/transport"
import {
  decideReport,
  hideForRemoval,
  removalNotice,
  staffReports,
  submitReport,
  type ReportDeps,
  type ReportInput,
} from "../../lib/reports"
import { testDb } from "../support/db"
import { isPublishedSlug } from "../support/listing-status"
import { removeStaffAccounts, staffAccount, staffSession } from "../support/staff-session"

// Ticket 47 (FR-052, FR-019; spec §8 scenario 15; TEST-SEAMS S2, S6): a removal or privacy request through lib/reports
// and migrations 0020–0021. It needs an address and a reason, gets a due date one month out (the database's, never the
// caller's), comes first in the queue, can hide its listing at once (the publishing service), and its decision notice
// carries the reason only. D2, which no other integration suite changes; it is published again afterwards.
const db = testDb()
const app = db.pools.app
const SHOP = "d0000000-0000-4000-8000-000000000002"
const SLUG = "demo-riso-studio-02"
const run = `t47-${Date.now()}`
const REASON = "The person asked to be removed and the listing names them"
let editor: Awaited<ReturnType<typeof staffSession>>
let started = ""

const input = (fields: Partial<ReportInput>): ReportInput => ({
  kind: "removal_privacy",
  field: "",
  value: "",
  evidence: "",
  details: "",
  email: "",
  notify: false,
  trap: "",
  ...fields,
})
let client = 0
const deps = (transport = new FakeTransport()): ReportDeps => ({
  db: app,
  publicDb: db.pools.public,
  transport,
  hmacSecret: process.env.ABUSE_HMAC_SECRET,
})
const submit = (fields: Partial<ReportInput>, transport?: FakeTransport) =>
  submitReport(SHOP, input(fields), `198.51.100.${++client + 100}`, deps(transport))
const latest = () =>
  db
    .asAdmin<Record<string, unknown> & { id: string }>(
      "select *, due_on::text as due from public.reports where shop_id = $1 and created_at >= $2 order by created_at desc limit 1",
      [SHOP, started],
    )
    .then((rows) => rows[0]!)

beforeAll(async () => {
  editor = await staffAccount(db, run)
  started = (await db.asAdmin<{ now: string }>("select now()::text as now"))[0]!.now
  await db.asAdmin("delete from public.nomination_requests")
})
afterAll(async () => {
  await db.asAdmin(
    "update public.shops set listing_status = 'published', status_reason = null where id = $1",
    [SHOP],
  )
  await db.asAdmin("delete from public.reports where created_at >= $1", [started])
  await db.asAdmin("delete from public.nomination_requests")
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

describe("a removal or privacy request", () => {
  it("needs an address for the decision and a reason", async () => {
    const result = await submit({ details: "short" })
    expect(result.status === "invalid" && Object.keys(result.errors).sort()).toEqual([
      "details",
      "email",
    ])
  })

  it("is filed with its address, a due date one month out, and an acknowledgement", async () => {
    const transport = new FakeTransport()
    expect(
      await submit(
        { details: "This listing names me; please remove it.", email: "Person@Example.test" },
        transport,
      ),
    ).toEqual({ status: "received" })
    const row = await latest()
    const [{ due }] = (await db.asAdmin<{ due: string }>(
      "select (now() + interval '1 month')::date::text as due",
    )) as [{ due: string }]
    expect(row).toMatchObject({
      kind: "removal_privacy",
      field: null,
      requester_email: "person@example.test",
      due,
      status: "pending",
    })
    expect(transport.sent).toHaveLength(1)
    expect(transport.sent[0]).toMatchObject({
      to: "person@example.test",
      subject: "We received your request about Demo Riso Studio 02",
    })
  })

  it("comes first in the queue, with its due date and without its address", async () => {
    expect((await submit({ kind: "correction", field: "name", value: "Later name" })).status).toBe(
      "received",
    )
    const queue = (await staffReports(app, editor))!.filter(
      (r) => r.shopId === SHOP && r.status === "pending",
    )
    expect(queue.map((r) => r.kind)).toEqual(["removal_privacy", "correction"])
    expect(queue[0]).toMatchObject({ suppressedAt: null })
    expect(queue[0]!.dueOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(JSON.stringify(queue)).not.toContain("person@example.test")
  })

  it("hides the listing at once while deciding: it answers like a listing that never existed (FR-019)", async () => {
    const [request] = (await staffReports(app, editor))!.filter(
      (r) => r.shopId === SHOP && r.kind === "removal_privacy",
    )
    expect(await hideForRemoval(app, editor, request!.id, "Hidden while deciding")).toBe("done")
    expect(await isPublishedSlug(SLUG)).toBe(false)
    expect(await db.asPublic("select 1 from public.public_shops where id = $1", [SHOP])).toEqual([])
    expect(await hideForRemoval(app, editor, request!.id, "Again")).toBe("conflict") // once
    const [correction] = (await staffReports(app, editor))!.filter(
      (r) => r.shopId === SHOP && r.kind === "correction",
    )
    expect(await hideForRemoval(app, editor, correction!.id, "Not a removal")).toBe("conflict")
    expect(await hideForRemoval(app, { ...editor, sessionToken: "forged" }, request!.id, "x")).toBe(
      "refused",
    )
  })

  it("restores the listing when the request is rejected after hiding it, and mails only the reason", async () => {
    const [request] = (await staffReports(app, editor))!.filter(
      (r) => r.shopId === SHOP && r.kind === "removal_privacy",
    )
    expect(await removalNotice(app, editor, request!.id)).toBeNull() // not decided yet
    expect(
      await decideReport(app, editor, request!.id, "rejected", REASON, "Internal: phoned them"),
    ).toMatchObject({ outcome: "done", changed: true })
    expect(await isPublishedSlug(SLUG)).toBe(true)
    expect(await removalNotice(app, editor, request!.id)).toEqual({
      email: "person@example.test",
      shopName: "Demo Riso Studio 02",
      status: "rejected",
      reason: REASON,
      detail: null, // the whole listing (ticket 92)
    })
    const [correction] = (await staffReports(app, editor))!.filter(
      (r) => r.shopId === SHOP && r.kind === "correction",
    )
    expect(await removalNotice(app, editor, correction!.id)).toBeNull()
    await expect(
      removalNotice(app, { ...editor, sessionToken: "forged" }, request!.id),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("hides the listing when a request is approved without an earlier hide", async () => {
    expect(
      (await submit({ details: "Please remove this listing of me.", email: "two@example.test" }))
        .status,
    ).toBe("received")
    const request = await latest()
    expect(await decideReport(app, editor, request.id, "approved", REASON, "")).toMatchObject({
      outcome: "done",
      changed: true,
    })
    expect(await isPublishedSlug(SLUG)).toBe(false)
    // D-068: an approved removal is not restored by the ordinary action; an admin's documented review comes first.
    expect(await changeStatus(app, editor, SHOP, "suppressed", "Test: published again")).toBe(
      "privacy_removed",
    )
    const admin = await staffAccount(db, run, "admin")
    expect(await reviewRepublication(app, editor, SHOP, "An editor may not review this")).toBe(
      "refused",
    )
    expect(
      await reviewRepublication(app, admin, SHOP, "Test: the requester withdrew in writing"),
    ).toBe("done")
    expect(await changeStatus(app, editor, SHOP, "suppressed", "Test: published again")).toBe(
      "done",
    )
  })

  it("never restores a listing that something else hid", async () => {
    expect(
      (await submit({ details: "Please remove this listing of me.", email: "three@example.test" }))
        .status,
    ).toBe("received")
    const request = await latest()
    // An editor suppresses it for another reason; the request cannot record a hide, so rejecting it changes nothing.
    expect(await changeStatus(app, editor, SHOP, "published", "Moderation")).toBe("done")
    expect(await hideForRemoval(app, editor, request.id, "Hidden while deciding")).toBe(
      "not_public",
    )
    expect(await decideReport(app, editor, request.id, "rejected", REASON, "")).toMatchObject({
      changed: false,
    })
    expect(await isPublishedSlug(SLUG)).toBe(false)
  })

  it("gives the app role no way to set a due date or read an address", async () => {
    await expect(
      app.query(
        `insert into public.reports (id, shop_id, kind, details, requester_email, due_on)
         values (gen_random_uuid(), $1, 'removal_privacy', 'Remove this listing please.', 'a@b.example', '2099-01-01')`,
        [SHOP],
      ),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(app.query("select requester_email from public.reports")).rejects.toMatchObject({
      code: "42501",
    })
  })
})
