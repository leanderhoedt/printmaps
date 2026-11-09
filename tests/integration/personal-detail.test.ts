import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { FakeTransport } from "../../lib/mail/transport"
import { proposeEdit } from "../../lib/owners"
import {
  decideReport,
  hideForRemoval,
  removalNotice,
  submitReport,
  type ReportDeps,
  type ReportInput,
} from "../../lib/reports"
import { testDb } from "../support/db"
import { staffSession } from "../support/staff-session"

// Ticket 92 (D-052, FR-052.7): a removal or privacy request about one personal detail, through lib/reports and migration
// 0026. On a published listing made for this file (U-OWNER1 manages it): approving erases that detail only, everywhere
// the app keeps it, keeps a keyed hash so the value never returns, and leaves the listing published; rejecting changes
// nothing. Rows made here are removed afterwards.
const db = testDb()
const app = db.pools.app
const run = `t92-${Date.now()}`
const [EDITOR, OWNER1] = [2, 3].map((n) => `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`)
const EMAIL = `private.person.${Date.now()}@example.com`
const PHONE = "+32 9 123 45 67"
const DESCRIPTION = `Run by Jan Example, who answers on ${PHONE}. Risograph and letterpress.`
const REASON = "The address is a person's, not the business's"
let shop = ""
let editor: Awaited<ReturnType<typeof staffSession>>
let owner: Awaited<ReturnType<typeof staffSession>>
let client = 0

const deps = (): ReportDeps => ({
  db: app,
  publicDb: db.pools.public,
  transport: new FakeTransport(),
  hmacSecret: process.env.ABUSE_HMAC_SECRET,
})
const request = (field: string, details: string) =>
  submitReport(
    shop,
    {
      kind: "removal_privacy",
      field,
      value: "",
      evidence: "",
      details,
      email: `requester-${run}@example.test`,
      notify: false,
      trap: "",
    } satisfies ReportInput,
    `198.51.100.${++client + 150}`,
    deps(),
  )
const latest = () =>
  db
    .asAdmin<{ id: string; field: string | null; details: string }>(
      "select id, field, details from public.reports where shop_id = $1 and kind = 'removal_privacy' order by created_at desc limit 1",
      [shop],
    )
    .then((rows) => rows[0]!)
const published = () =>
  db
    .asPublic<{
      public_email: string | null
      public_phone: string | null
      description: string | null
    }>("select public_email, public_phone, description from public.public_shops where id = $1", [
      shop,
    ])
    .then((rows) => rows[0] ?? null)

beforeAll(async () => {
  editor = await staffSession(db, run, EDITOR)
  owner = await staffSession(db, run, OWNER1, { stepUp: false })
  const [row] = await db.asAdmin<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo, public_email,
                               public_phone, contact_permission_on, contact_source, description)
     values ($1, 'Demo Detail Shop', 'a0000000-0000-4000-8000-000000000001', 'city', 'published', true, $2, $3,
             current_date, 'self_report', $4) returning id`,
    [`${run}-shop`, EMAIL, PHONE, DESCRIPTION],
  )
  shop = row!.id
  await db.asAdmin(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
    [shop, OWNER1],
  )
  // An earlier revision that carried the address, as an approved owner edit would have left it.
  await db.asAdmin(
    "insert into public.shop_revisions (shop_id, field, before, after, actor) values ($1, 'public_email', null, $2, $3)",
    [shop, EMAIL, EDITOR],
  )
})
afterAll(async () => {
  await db.asAdmin("delete from public.shops where id = $1", [shop])
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await db.asAdmin("delete from public.staff_factors where user_id = $1", [EDITOR])
  await db.end()
})

describe("removing one personal detail (FR-052.7)", () => {
  it("files a request about one detail, without hiding the listing", async () => {
    expect(
      (await request("public_email", `Please remove ${EMAIL}, it is my private address.`)).status,
    ).toBe("received")
    expect(await latest()).toMatchObject({ field: "public_email" })
    expect(await published()).toMatchObject({ public_email: EMAIL })
    // A detail the form does not offer is refused.
    expect((await request("website", "Please remove the website of this listing.")).status).toBe(
      "invalid",
    )
  })

  it("approving erases the detail everywhere, keeps the listing published, and never keeps the value", async () => {
    // A waiting owner proposal carrying the same address goes with it.
    expect(await proposeEdit(app, owner, shop, "public_email", EMAIL)).toBe("done")
    const req = await latest()
    expect(await decideReport(app, editor, req.id, "approved", REASON, "")).toMatchObject({
      outcome: "done",
      changed: true,
    })
    expect(await published()).toEqual({
      public_email: null,
      public_phone: PHONE,
      description: DESCRIPTION,
    })
    const text = JSON.stringify(
      await db.asAdmin(
        `select (select json_agg(v) from public.shop_revisions v where v.shop_id = $1) as revisions,
                (select json_agg(r) from public.reports r where r.shop_id = $1) as reports,
                (select json_agg(e) from public.erased_details e where e.shop_id = $1) as erased,
                (select json_agg(a) from public.audit_events a where a.details->>'shop' = $1::text) as audit`,
        [shop],
      ),
    )
    expect(text).not.toContain(EMAIL)
    expect(text).toContain("[removed on request]")
    const [erased] = await db.asAdmin<{ field: string; value_hash: string }>(
      "select field, value_hash from public.erased_details where shop_id = $1",
      [shop],
    )
    expect(erased).toMatchObject({
      field: "public_email",
      value_hash: expect.stringMatching(/^[0-9a-f]{64}$/),
    })
    expect(await removalNotice(app, editor, req.id)).toMatchObject({
      status: "approved",
      detail: "public_email",
    })
  })

  it("refuses the erased value when it is proposed again, however it is written", async () => {
    expect(await proposeEdit(app, owner, shop, "public_email", EMAIL.toUpperCase())).toBe("erased")
    expect(await proposeEdit(app, owner, shop, "public_email", `other-${run}@example.com`)).toBe(
      "done",
    )
  })

  it("redacts the description with the editor's text, and normalises a phone number when it compares", async () => {
    expect(
      (await request("description", "The description names me and my phone number.")).status,
    ).toBe("received")
    const req = await latest()
    expect(
      await decideReport(app, editor, req.id, "approved", REASON, "", "Risograph and letterpress."),
    ).toMatchObject({ outcome: "done", changed: true })
    expect(await published()).toMatchObject({ description: "Risograph and letterpress." })
    expect(
      (await request("public_phone", `Please remove ${PHONE}, it is my own phone.`)).status,
    ).toBe("received")
    expect(
      await decideReport(app, editor, (await latest()).id, "approved", REASON, ""),
    ).toMatchObject({
      changed: true,
    })
    expect(await published()).toMatchObject({ public_phone: null })
    expect(await proposeEdit(app, owner, shop, "public_phone", "+3291234567")).toBe("erased")
  })

  it("rejecting changes nothing; a listing hidden while deciding is shown again either way", async () => {
    await db.asAdmin("update public.shops set public_email = 'info@example.com' where id = $1", [
      shop,
    ])
    expect(
      (await request("public_email", "Please remove info@example.com from this listing.")).status,
    ).toBe("received")
    const req = await latest()
    expect(await hideForRemoval(app, editor, req.id, "Hidden while deciding")).toBe("done")
    expect(await published()).toBeNull()
    expect(
      await decideReport(app, editor, req.id, "rejected", "It is the business's own address", ""),
    ).toMatchObject({ outcome: "done", changed: true })
    expect(await published()).toMatchObject({ public_email: "info@example.com" })
  })

  it("'other personal data' records the decision only; the app role reaches neither the key nor the hashes", async () => {
    expect((await request("other", "My home address is in a photo caption.")).status).toBe(
      "received",
    )
    const before = await published()
    expect(
      await decideReport(app, editor, (await latest()).id, "approved", REASON, ""),
    ).toMatchObject({
      outcome: "done",
      changed: false,
    })
    expect(await published()).toEqual(before)
    for (const sql of ["select * from public.erasure_key", "select * from public.erased_details"])
      await expect(db.asApp(sql), sql).rejects.toMatchObject({ code: "42501" })
    for (const sql of [
      "select public.erase_detail(gen_random_uuid(), 'public_email', null, gen_random_uuid(), null)",
      "select public.erased_hash('public_email', 'x')",
    ])
      await expect(db.asApp(sql), sql).rejects.toMatchObject({ code: "42501" })
  })
})
