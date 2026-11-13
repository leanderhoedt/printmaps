import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { FakeTransport } from "../../lib/mail/transport"
import {
  decideReport,
  staffReports,
  submitReport,
  type ReportDeps,
  type ReportInput,
} from "../../lib/reports"
import { testDb } from "../support/db"
import {
  removeStaffAccounts,
  staffAccount,
  staffSession,
  verifiedAccount,
} from "../support/staff-session"

// Ticket 38 (FR-021, FR-035, FR-013; spec §8 scenario 4; TEST-SEAMS S2 C-XSS): anyone files a correction or a problem
// report on a published listing through lib/reports and migration 0016; nothing public changes until an editor
// decides. An approved correction applies as a revision with the value before and after; a rejected one, a problem
// report and a value the listing cannot take change nothing. What the visitor typed is stored as text. Shops D5 and D8,
// which no other suite changes; their fields are put back afterwards, and audit rows are read from this run's first id.
const db = testDb()
const app = db.pools.app
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const SHOP = D(8)
const OTHER = D(5)
let EDITOR = "" // this file's own editor (staffAccount, beforeAll)
const XSS = `<img src=x onerror="alert('xss')"><script>alert(1)</script>`
const REASON = "Matches the shop's own website"
const NOTE = "Internal: checked the website footer"

const blank: ReportInput = {
  kind: "correction",
  field: "",
  value: "",
  evidence: "",
  details: "",
  email: "",
  notify: false,
  trap: "",
}
const input = (fields: Partial<ReportInput>): ReportInput => ({ ...blank, ...fields })
const deps = (transport = new FakeTransport()): ReportDeps => ({
  db: app,
  publicDb: db.pools.public,
  transport,
  hmacSecret: process.env.ABUSE_HMAC_SECRET,
})
let ipCounter = 0
const ip = () => `198.51.100.${++ipCounter}` // a fresh client for every test, so no test shares the limit
const run = `t38-${Date.now()}`
const listing = (shop: string) =>
  db
    .asPublic<{
      name: string
      website: string | null
      postal_code: string | null
      description: string | null
    }>("select name, website, postal_code, description from public.public_shops where id = $1", [
      shop,
    ])
    .then((rows) => rows[0]!)
const reportsOf = (shop: string) =>
  db.asAdmin<Record<string, unknown> & { id: string }>(
    "select * from public.reports where shop_id = $1 and created_at >= $2 order by created_at",
    [shop, started],
  )
/** Files a report as a visitor and returns its id. */
async function file(shop: string, fields: Partial<ReportInput>) {
  expect(await submitReport(shop, input(fields), ip(), deps())).toEqual({ status: "received" })
  return (await reportsOf(shop)).at(-1)!.id
}

let editor: Awaited<ReturnType<typeof staffSession>>
let started = ""
let firstEvent = 0
let original: Record<string, Awaited<ReturnType<typeof listing>>> = {}

beforeAll(async () => {
  editor = await staffAccount(db, run)
  EDITOR = editor.userId
  const [row] = await db.asAdmin<{ now: string; max: number }>(
    "select now()::text as now, coalesce(max(id), 0)::int as max from public.audit_events",
  )
  started = row!.now
  firstEvent = row!.max
  original = { [SHOP]: await listing(SHOP), [OTHER]: await listing(OTHER) }
})
beforeEach(async () => {
  await db.asAdmin("delete from public.nomination_requests")
})
afterAll(async () => {
  for (const [id, shop] of Object.entries(original))
    await db.asAdmin(
      "update public.shops set name = $2, website = $3, postal_code = $4, description = $5 where id = $1",
      [id, shop.name, shop.website, shop.postal_code, shop.description],
    )
  // A revision outlives its report (on delete set null), so this run's go first.
  await db.asAdmin("delete from public.shop_revisions where created_at >= $1", [started])
  await db.asAdmin("delete from public.reports where created_at >= $1", [started])
  await db.asAdmin("delete from public.nomination_requests")
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

describe("filing a report", () => {
  it("stores a correction as pending, audits it without the visitor's details, and changes nothing public", async () => {
    const before = await listing(SHOP)
    const transport = new FakeTransport()
    const result = await submitReport(
      SHOP,
      input({
        field: "website",
        value: "https://screen-print-08.example/",
        evidence: "https://screen-print-08.example/contact",
        details: "They moved to a new domain.",
        email: "Visitor@Example.test",
        notify: true,
      }),
      ip(),
      deps(transport),
    )
    expect(result).toEqual({ status: "received" })
    const [row] = await reportsOf(SHOP)
    expect(row).toMatchObject({
      kind: "correction",
      field: "website",
      suggested_value: "https://screen-print-08.example/",
      evidence_url: "https://screen-print-08.example/contact",
      details: "They moved to a new domain.",
      status: "pending",
    })
    expect(JSON.stringify(row)).not.toContain("example.test") // the address only receives the receipt
    expect(await listing(SHOP)).toEqual(before)
    // The 07 receipt: the listing's own name, nothing the visitor typed.
    expect(transport.sent).toHaveLength(1)
    expect(transport.sent[0]!.to).toBe("visitor@example.test")
    expect(JSON.stringify(transport.sent[0])).toContain(before.name)
    expect(JSON.stringify(transport.sent[0])).not.toContain("new domain")
    const events = await db.asAdmin<{ actor: string; details: Record<string, unknown> }>(
      "select actor, details from public.audit_events where id > $1 and action = 'report.created' and details->>'report' = $2",
      [firstEvent, row!.id],
    )
    expect(events).toEqual([
      {
        actor: "public",
        details: { report: row!.id, shop: SHOP, kind: "correction", field: "website" },
      },
    ])
  })

  it("sends no receipt unless the visitor asked for one", async () => {
    const transport = new FakeTransport()
    expect(
      await submitReport(
        SHOP,
        input({ field: "name", value: "Demo Screen Print", email: "quiet@example.test" }),
        ip(),
        deps(transport),
      ),
    ).toEqual({ status: "received" })
    expect(transport.sent).toEqual([])
  })

  it("accepts only a public web address as a website or evidence (docs/05: no internal host)", async () => {
    for (const address of [
      "http://169.254.169.254/latest/meta-data",
      "http://localhost:3000/",
      "http://10.0.0.1/",
      "https://printer.internal/",
      "https://user:secret@example.com/",
    ]) {
      const result = await submitReport(
        SHOP,
        input({ field: "website", value: address, evidence: address }),
        ip(),
        deps(),
      )
      expect(result.status === "invalid" && Object.keys(result.errors).sort(), address).toEqual([
        "evidence",
        "value",
      ])
    }
  })

  it("returns every error at once, keyed by field", async () => {
    const correction = await submitReport(
      SHOP,
      input({
        evidence: "javascript:alert(1)",
        email: "not-an-address",
        details: "x".repeat(1001),
      }),
      ip(),
      deps(),
    )
    expect(correction.status).toBe("invalid")
    expect(Object.keys(correction.status === "invalid" ? correction.errors : {}).sort()).toEqual([
      "details",
      "email",
      "evidence",
      "field",
      "value",
    ])
    const problem = await submitReport(
      SHOP,
      input({ kind: "report_problem", details: "short", notify: true }),
      ip(),
      deps(),
    )
    expect(problem.status === "invalid" && Object.keys(problem.errors).sort()).toEqual([
      "details",
      "notify",
    ])
    expect(await reportsOf(SHOP)).toHaveLength(2) // the two from above, nothing more
  })

  it("stores a problem report without a field, and a script payload as plain text (C-XSS)", async () => {
    const id = await file(SHOP, {
      kind: "report_problem",
      field: "name",
      value: "ignored",
      details: XSS,
    })
    const [row] = await db.asAdmin(
      "select kind, field, suggested_value, details from public.reports where id = $1",
      [id],
    )
    expect(row).toEqual({
      kind: "report_problem",
      field: null,
      suggested_value: null,
      details: XSS,
    })
  })

  it("answers a bot that fills the hidden field as a person, and stores nothing", async () => {
    const count = (await reportsOf(SHOP)).length
    expect(
      await submitReport(SHOP, input({ field: "name", value: "Bot", trap: "x" }), ip(), deps()),
    ).toEqual({ status: "received" })
    expect(await reportsOf(SHOP)).toHaveLength(count)
  })

  it("refuses a listing that is not published, or an id that is not one", async () => {
    for (const shop of [D(15), D(17), "not-a-uuid", "d0000000-0000-4000-8000-000000009999"])
      expect(
        (await submitReport(shop, input({ field: "name", value: "New name" }), ip(), deps()))
          .status,
      ).toBe("failed")
    const [{ n }] = (await db.asAdmin<{ n: number }>(
      "select count(*)::int as n from public.reports where shop_id = any($1::uuid[]) and created_at >= $2",
      [[D(15), D(17)], started],
    )) as [{ n: number }]
    expect(n).toBe(0)
  })

  it("limits each client to 5 reports an hour, apart from its nominations", async () => {
    const client = ip()
    for (let i = 0; i < 5; i++)
      expect(
        (await submitReport(OTHER, input({ field: "other", value: `Note ${i}` }), client, deps()))
          .status,
      ).toBe("received")
    expect(
      await submitReport(OTHER, input({ field: "other", value: "Note 6" }), client, deps()),
    ).toMatchObject({ status: "rate_limited", minutes: 60 })
    expect(await reportsOf(OTHER)).toHaveLength(5)
  })

  it("sends at most 5 receipts an hour to one address, from any number of clients", async () => {
    const transport = new FakeTransport()
    for (let i = 0; i < 6; i++)
      await submitReport(
        OTHER,
        input({
          field: "other",
          value: `Receipt ${i}`,
          email: `flood+${i}@example.test`,
          notify: true,
        }),
        ip(),
        deps(transport),
      )
    expect(transport.sent).toHaveLength(5)
  })

  it("gives the app role no way to read a report, change a listing or file a decided report", async () => {
    for (const sql of [
      "select details from public.reports",
      "select * from public.shop_revisions",
      `update public.shops set name = 'Hijacked' where id = '${SHOP}'`,
      `insert into public.reports (shop_id, kind, field, suggested_value, status)
       values ('${SHOP}', 'correction', 'name', 'Hijacked', 'approved')`,
    ])
      await expect(app.query(sql)).rejects.toMatchObject({ code: "42501" })
  })
})

describe("deciding a report", () => {
  it("shows staff the queue without the visitor's address, and nobody else", async () => {
    const reports = (await staffReports(app, editor))!
    const mine = reports.filter((r) => r.shopId === SHOP && r.status === "pending")
    expect(mine.length).toBeGreaterThan(0)
    expect(mine[0]).toMatchObject({ shopSlug: "demo-screen-print-08" })
    expect(JSON.stringify(reports)).not.toContain("example.test")
    const pendingTimes = reports.filter((r) => r.status === "pending").map((r) => r.createdAt)
    expect(pendingTimes).toEqual([...pendingTimes].sort()) // oldest first
    const visitor = await verifiedAccount(db, run, `${run}@reports.example.test`)
    const notStepped = await staffSession(db, run, EDITOR, { stepUp: false })
    for (const actor of [visitor, notStepped]) {
      expect(await staffReports(app, actor)).toBeNull()
      const [report] = await reportsOf(SHOP)
      expect(await decideReport(app, actor, report!.id, "approved", REASON, "")).toMatchObject({
        outcome: "refused",
      })
    }
    await db.asAdmin('delete from auth."user" where id = $1', [visitor.userId])
  })

  it("applies an approved name correction as a revision, audited, once (scenario 4)", async () => {
    const before = await listing(SHOP)
    const id = await file(SHOP, { field: "name", value: "  Demo Screen Print Corrected  " })
    expect(await decideReport(app, editor, id, "approved", REASON, NOTE)).toEqual({
      outcome: "done",
      shop: SHOP,
      changed: true,
    })
    expect((await listing(SHOP)).name).toBe("Demo Screen Print Corrected")
    const revisions = await db.asAdmin(
      "select field, before, after, actor from public.shop_revisions where report_id = $1",
      [id],
    )
    expect(revisions).toEqual([
      { field: "name", before: before.name, after: "Demo Screen Print Corrected", actor: EDITOR },
    ])
    const decided = (await staffReports(app, editor))!.find((r) => r.id === id)
    expect(decided).toMatchObject({
      status: "approved",
      reason: REASON,
      note: NOTE,
      before: before.name,
    })
    const events = await db.asAdmin<{
      actor: string
      db_role: string
      details: Record<string, unknown>
    }>(
      "select actor, db_role, details from public.audit_events where id > $1 and action = 'report.approved' and details->>'report' = $2",
      [firstEvent, id],
    )
    expect(events).toEqual([
      {
        actor: EDITOR,
        db_role: "report_reviewer",
        details: {
          report: id,
          shop: SHOP,
          kind: "correction",
          field: "name",
          owner: false,
          applied: true,
          reason: REASON,
          noted: true,
        },
      },
    ])
    expect(await decideReport(app, editor, id, "rejected", REASON, "")).toMatchObject({
      outcome: "conflict",
    })
  })

  it("applies a description with markup as the same text, and a postal code of the place, normalised", async () => {
    const description = await file(SHOP, { field: "description", value: XSS })
    expect((await decideReport(app, editor, description, "approved", REASON, "")).changed).toBe(
      true,
    )
    expect((await listing(SHOP)).description).toBe(XSS)
    const postal = await file(SHOP, { field: "postal_code", value: "90 50" })
    expect((await decideReport(app, editor, postal, "approved", REASON, "")).changed).toBe(true)
    expect((await listing(SHOP)).postal_code).toBe("9050")
    const [revision] = await db.asAdmin(
      "select before, after from public.shop_revisions where report_id = $1",
      [postal],
    )
    expect(revision).toEqual({ before: "9000", after: "9050" })
  })

  it("refuses a value the listing cannot take, and leaves the listing and the report as they were", async () => {
    const before = await listing(SHOP)
    // C-XSS: the form refuses a website that is not one; the database refuses it too, should one get in.
    expect(
      await submitReport(
        SHOP,
        input({ field: "website", value: "javascript:alert(1)" }),
        ip(),
        deps(),
      ),
    ).toMatchObject({ status: "invalid", errors: { value: expect.any(String) } })
    const [smuggled] = await db.asAdmin<{ id: string }>(
      `insert into public.reports (shop_id, kind, field, suggested_value)
       values ($1, 'correction', 'website', 'javascript:alert(document.cookie)') returning id`,
      [SHOP],
    )
    for (const [field, value] of [
      ["website", smuggled!.id],
      ["postal_code", "1000"], // Brussels, not Ghent
      ["name", "X"],
    ] as const) {
      const id = field === "website" ? value : await file(SHOP, { field, value })
      expect(await decideReport(app, editor, id, "approved", REASON, "")).toMatchObject({
        outcome: "invalid",
      })
      const [row] = await db.asAdmin("select status from public.reports where id = $1", [id])
      expect(row).toEqual({ status: "pending" })
      await decideReport(app, editor, id, "rejected", "Not a valid value", "")
    }
    expect(await listing(SHOP)).toEqual(before)
  })

  it("changes nothing on a rejection, a problem report or a capability correction", async () => {
    const before = await listing(OTHER)
    const rejected = await file(OTHER, { field: "name", value: "Rejected Name" })
    expect(
      await decideReport(app, editor, rejected, "rejected", "No evidence for this", NOTE),
    ).toEqual({
      outcome: "done",
      shop: OTHER,
      changed: false,
    })
    const problem = await file(OTHER, {
      kind: "report_problem",
      details: "The shop seems to have closed.",
    })
    const capability = await file(OTHER, {
      field: "capability",
      value: "They no longer do letterpress.",
    })
    for (const id of [problem, capability])
      expect((await decideReport(app, editor, id, "approved", REASON, "")).changed).toBe(false)
    expect(await listing(OTHER)).toEqual(before)
    const revisions = await db.asAdmin(
      "select 1 from public.shop_revisions where report_id = any($1::uuid[])",
      [[rejected, problem, capability]],
    )
    expect(revisions).toEqual([])
  })

  it("refuses a decision without a reason, or with a note out of bounds", async () => {
    const id = await file(OTHER, { field: "website", value: "https://letterpress-05.example/" })
    for (const [reason, note] of [
      ["", ""],
      [REASON, "n".repeat(2001)],
    ])
      expect(await decideReport(app, editor, id, "approved", reason!, note!)).toMatchObject({
        outcome: "invalid",
      })
  })
})
