import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { FakeTransport } from "../../lib/mail/transport"
import { proposeEdit } from "../../lib/owners"
import { exportPersonalData } from "../../lib/privacy-export"
import {
  decideReport,
  hideForRemoval,
  removalNotice,
  submitReport,
  type ReportDeps,
  type ReportInput,
} from "../../lib/reports"
import { testDb } from "../support/db"
import { removeStaffAccounts, staffAccount, staffSession } from "../support/staff-session"

// Ticket 92 (D-052, FR-052.7): a removal or privacy request about one personal detail, through lib/reports and migration
// 0026. On a published listing made for this file (U-OWNER1 manages it): approving erases that detail only, from the
// listing and every copy of its history the app keeps, keeps a keyed hash so the value never returns, and leaves the
// listing published; rejecting changes nothing. Rows made here are removed afterwards.
const db = testDb()
const app = db.pools.app
const run = `t92-${Date.now()}`
const OWNER1 = "c0000000-0000-4000-8000-000000000003"
let EDITOR = "" // this file's own editor (staffAccount, beforeAll)
const EMAIL = `private.person.${Date.now()}@example.com`
const PHONE = "+32 9 223 45 67" // a test fixture in an allocated range (ticket 06 reads numbers with full metadata)
const NAME = "Jan Example"
const DESCRIPTION = `Run by ${NAME}, who answers on ${PHONE}. Risograph and letterpress.`
const REASON = "A person's own detail, not the business's"
let shop = ""
let admin: Awaited<ReturnType<typeof staffSession>>
let editor: Awaited<ReturnType<typeof staffSession>>
let owner: Awaited<ReturnType<typeof staffSession>>
let client = 0
const NET = Math.floor(Date.now() / 60_000) % 250

const deps = (): ReportDeps => ({
  db: app,
  publicDb: db.pools.public,
  transport: new FakeTransport(),
  hmacSecret: process.env.ABUSE_HMAC_SECRET,
})
const send = (input: Partial<ReportInput>) =>
  submitReport(
    shop,
    {
      kind: "removal_privacy",
      field: "",
      value: "",
      evidence: "",
      details: "",
      email: `requester-${run}@example.test`,
      notify: false,
      trap: "",
      ...input,
    } satisfies ReportInput,
    `198.51.${NET}.${++client}`, // a fresh network per run: the request limit is per address and hour
    deps(),
  )
const request = (field: string, details: string) => send({ field, details })
const latest = (kind = "removal_privacy") =>
  db
    .asAdmin<{ id: string; field: string | null; details: string }>(
      "select id, field, details from public.reports where shop_id = $1 and kind = $2 order by created_at desc limit 1",
      [shop, kind],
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
/** Everything the app keeps about this listing's history, as one lower-case text. */
const history = async () =>
  JSON.stringify(
    await db.asAdmin(
      `select (select json_agg(v) from public.shop_revisions v where v.shop_id = $1) as revisions,
              (select json_agg(r) from public.reports r where r.shop_id = $1) as reports,
              (select json_agg(e) from public.erased_details e where e.shop_id = $1) as erased,
              (select json_agg(a) from public.audit_events a where a.details->>'shop' = $1::text) as audit`,
      [shop],
    ),
  ).toLowerCase()

beforeAll(async () => {
  admin = await staffAccount(db, run, "admin")
  editor = await staffAccount(db, run)
  EDITOR = editor.userId
  owner = await staffSession(db, run, OWNER1, { stepUp: false })
  const [row] = await db.asAdmin<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo, public_phone,
                               contact_permission_on, contact_source, description)
     values ($1, 'Demo Detail Shop', 'a0000000-0000-4000-8000-000000000001', 'city', 'published', true, $2,
             current_date, 'self_report', $3) returning id`,
    [`${run}-shop`, PHONE, DESCRIPTION],
  )
  shop = row!.id
  await db.asAdmin(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
    [shop, OWNER1],
  )
})
afterAll(async () => {
  await db.asAdmin("delete from public.submissions where hinted_shop_id = $1", [shop])
  await db.asAdmin("delete from public.shops where id = $1", [shop])
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

describe("removing one personal detail (FR-052.7)", () => {
  it("files a request about one detail, without hiding the listing", async () => {
    // The owner's address reaches the listing the usual way: an approved proposal, with its revision and audit event.
    expect(await proposeEdit(app, owner, shop, "public_email", EMAIL)).toBe("done")
    expect(
      await decideReport(app, editor, (await latest("correction")).id, "approved", "Checked", ""),
    ).toMatchObject({ outcome: "done", changed: true })
    expect(
      (await send({ kind: "report_problem", details: `Mail to ${EMAIL} bounces, please check.` }))
        .status,
    ).toBe("received")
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

  it("approving erases the detail from every copy, rejects proposals carrying it, and keeps the listing", async () => {
    // A waiting owner proposal carrying the same address, written differently, goes with it.
    expect(await proposeEdit(app, owner, shop, "public_email", EMAIL.toUpperCase())).toBe("done")
    const req = await latest()
    // A reason that repeats the value would store it again: refused.
    expect(
      await decideReport(app, editor, req.id, "approved", `Removed ${EMAIL} as asked`, ""),
    ).toMatchObject({ outcome: "names_detail" })
    expect(await decideReport(app, editor, req.id, "approved", REASON, "")).toMatchObject({
      outcome: "done",
      changed: true,
    })
    expect(await published()).toEqual({
      public_email: null,
      public_phone: PHONE,
      description: DESCRIPTION,
    })
    const text = await history()
    expect(text).not.toContain(EMAIL.toLowerCase())
    expect(text).toContain("[removed on request]")
    expect(text).toContain("mail to [removed on request] bounces") // the other report keeps its sense
    const [rejected] = await db.asAdmin<{ status: string; reason: string }>(
      `select status, decision_reason as reason from public.reports
       where shop_id = $1 and kind = 'correction' and owner_id = $2 order by created_at desc limit 1`,
      [shop, OWNER1],
    )
    expect(rejected).toEqual({ status: "rejected", reason: REASON })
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
    // The trail keeps the kind of detail, the actor and the time.
    const [event] = await db.asAdmin<{ actor: string; field: string; at: string }>(
      `select actor, details->>'field' as field, at from public.audit_events
       where action = 'report.approved' and details->>'report' = $1`,
      [req.id],
    )
    expect(event).toMatchObject({ actor: EDITOR, field: "public_email", at: expect.anything() })
  })

  it("refuses the erased value when it is proposed again, however it is written", async () => {
    expect(await proposeEdit(app, owner, shop, "public_email", EMAIL.toUpperCase())).toBe("erased")
    expect(await proposeEdit(app, owner, shop, "public_email", `other-${run}@example.com`)).toBe(
      "done",
    )
    // Nor in another field of the listing.
    expect(await proposeEdit(app, owner, shop, "description", `Write to ${EMAIL}.`)).toBe("erased")
  })

  it("lists the listing in the export for the erased address", async () => {
    const found = await exportPersonalData(app, admin, EMAIL)
    if (typeof found === "string") throw new Error(found)
    expect(found.erased_on_request).toEqual([
      expect.objectContaining({ listing: "Demo Detail Shop", field: "public_email" }),
    ])
  })

  it("redacts the description with the editor's text and keeps the named data out of it", async () => {
    expect(
      (await request("description", "The description names me and my phone number.")).status,
    ).toBe("received")
    const req = await latest()
    const decide = (replacement: string, erase: string) =>
      decideReport(app, editor, req.id, "approved", REASON, "", replacement, erase)
    // The redaction must hold: something named, each in the old text, none left in the new one.
    for (const [replacement, erase] of [
      ["Risograph and letterpress.", ""],
      ["Risograph and letterpress.", "Someone Else"],
      [`Ask ${NAME}. Risograph and letterpress.`, NAME],
    ])
      expect(await decide(replacement!, erase!), erase).toMatchObject({ outcome: "invalid" })
    expect(await decide("Risograph and letterpress.", `${NAME}\n${PHONE}`)).toMatchObject({
      outcome: "done",
      changed: true,
    })
    // The number named in the description was also the listing's public phone: it goes from there too.
    expect(await published()).toMatchObject({
      description: "Risograph and letterpress.",
      public_phone: null,
    })
    const text = await history()
    expect(text).not.toContain(NAME.toLowerCase())
    expect(text).not.toContain(PHONE)
    // The named data is refused inside any description, however it is spaced or cased.
    for (const [value, outcome] of [
      ["Risograph. Ask for JAN  example.", "erased"],
      ["Risograph. Call +3292234567.", "erased"],
      ["Risograph and letterpress since 1990, run by Janet Examples.", "done"],
    ])
      expect(await proposeEdit(app, owner, shop, "description", value!), value).toBe(outcome)
    // A visitor's correction carrying it is refused when an editor approves it.
    expect(
      (
        await send({
          kind: "correction",
          field: "description",
          value: `Letterpress, ask ${NAME}`,
          details: "",
          email: "",
        })
      ).status,
    ).toBe("received")
    const correction = await latest("correction")
    expect(await decideReport(app, editor, correction.id, "approved", "Checked", "")).toMatchObject(
      { outcome: "erased" },
    )
    // It is rejected at once, and its value does not stay behind.
    const [after] = await db.asAdmin<{ status: string; value: string }>(
      "select status, suggested_value as value from public.reports where id = $1",
      [correction.id],
    )
    expect(after).toEqual({ status: "rejected", value: "[removed on request]" })
  })

  it("erases the phone number in all its forms, from other text of the listing too", async () => {
    // The phone is shown again and the description repeats it in its national form (as an editor's earlier edits
    // might have left them).
    await db.asAdmin("update public.shops set description = $2, public_phone = $3 where id = $1", [
      shop,
      "Risograph and letterpress. Call 09/223.45.67.",
      PHONE,
    ])
    expect(
      (await request("public_phone", "Please remove the phone, it is my own number.")).status,
    ).toBe("received")
    expect(
      await decideReport(app, editor, (await latest()).id, "approved", REASON, ""),
    ).toMatchObject({ changed: true })
    expect(await published()).toMatchObject({
      public_phone: null,
      description: "Risograph and letterpress. Call [removed on request].",
    })
    for (const written of ["+32 (0)9 223 45 67", "0032 9 223 45 67", "09 223 45 67", "+3292234567"])
      expect(await proposeEdit(app, owner, shop, "public_phone", written), written).toBe("erased")
  })

  it("erases the value a listing showed last when it no longer shows it, and answers 'empty' without one", async () => {
    // The address left the listing before the decision (an owner's edit), its revision keeps it.
    const gone = `gone.${run}@example.com`
    await db.asAdmin(
      `insert into public.shop_revisions (shop_id, field, before, after, actor)
       values ($1, 'public_email', $2, null, $3)`,
      [shop, gone, EDITOR],
    )
    await db.asAdmin("update public.shops set public_email = null where id = $1", [shop])
    expect((await request("public_email", `Please remove ${gone}, it was mine.`)).status).toBe(
      "received",
    )
    expect(
      await decideReport(app, editor, (await latest()).id, "approved", REASON, ""),
    ).toMatchObject({ outcome: "done" })
    expect(await history()).not.toContain(gone)
    expect(await proposeEdit(app, owner, shop, "public_email", gone)).toBe("erased")
    expect(
      (await request("public_phone", "Please remove the phone again, just in case.")).status,
    ).toBe("received")
    expect(
      await decideReport(app, editor, (await latest()).id, "approved", REASON, ""),
    ).toMatchObject({ outcome: "empty" })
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
    expect(await removalNotice(app, editor, req.id)).toMatchObject({
      status: "rejected",
      reason: "It is the business's own address",
      detail: "public_email",
    })
  })

  it("other personal data: named values leave the listing and stay off it; town only deletes the point", async () => {
    // The listing has an exact point (a home, say) and a search alias naming the person.
    await db.asAdmin(
      `update public.shops set location = extensions.st_point(3.7251, 51.0536, 4326)::extensions.geography,
                               location_precision = 'exact', aliases = array['Studio of Marie Exemplaire'],
                               description = 'Risograph. Ask for Marie Exemplaire at Kerkstraat 12.'
       where id = $1`,
      [shop],
    )
    // A suggestion that points at the listing, and a claim on it, whose texts name the person.
    await db.asAdmin(
      `insert into public.submissions (shop_name, name_key, place_id, identification, hinted_shop_id)
       values ('Studio Exemplaire', 'studio exemplaire', 'a0000000-0000-4000-8000-000000000001',
               'Ask Marie Exemplaire at the door', $1)`,
      [shop],
    )
    // A claim on the listing whose notes name the person.
    await db.asAdmin(
      `insert into public.claims (shop_id, user_id, status, role, other_evidence, notes)
       values ($1, $2, 'pending', 'owner', true, 'Marie Exemplaire runs it from home')`,
      [shop, OWNER1],
    )
    expect(
      (await request("other", "My home is the listing's address, and my name is on it.")).status,
    ).toBe("received")
    const req = (await latest()).id
    const decide = (erase: string, coarsen = false) =>
      decideReport(app, editor, req, "approved", REASON, "", "", erase, coarsen)
    // Approval needs at least one named value or Town only.
    expect(await decide("")).toMatchObject({ outcome: "invalid" })
    // A named value must be specific, and the business's own name is not a person's detail.
    expect(await decide("Marie")).toMatchObject({ outcome: "vague" })
    // Business words are not a person's detail: the business's name, its place, a specialty.
    for (const words of ["Demo Detail Shop", "Risograph", "Antwerpen"])
      expect(await decide(words), words).toMatchObject({ outcome: "business_field" })
    expect(await decide("Ghent")).toMatchObject({ outcome: "vague" }) // too short to name alone anyway
    expect(await decide("Marie Exemplaire\nKerkstraat 12", true)).toMatchObject({
      outcome: "done",
      changed: true,
    })
    expect(await published()).toMatchObject({
      description: "Risograph. Ask for [removed on request] at [removed on request].",
    })
    const [row] = await db.asAdmin<{
      precision: string
      point: boolean
      aliases: string[]
      withheld: boolean
    }>(
      `select location_precision as precision, location is not null as point, aliases,
              location_withheld_at is not null as withheld from public.shops where id = $1`,
      [shop],
    )
    expect(row).toEqual({ precision: "city", point: false, aliases: [], withheld: true })
    // The trail keeps the decision's shape, never the values.
    const [event] = await db.asAdmin<{ details: Record<string, unknown> }>(
      "select details from public.audit_events where action = 'privacy.erased' and details->>'report' = $1",
      [req],
    )
    expect(event!.details).toMatchObject({ field: "other", named: 2, town_only: true })
    expect(await history()).not.toContain("exemplaire")
    const [claim] = await db.asAdmin<{ notes: string }>(
      "select notes from public.claims where shop_id = $1 order by created_at desc limit 1",
      [shop],
    )
    expect(claim).toEqual({ notes: "[removed on request] runs it from home" })
    const [suggestion] = await db.asAdmin<{ identification: string }>(
      "select identification from public.submissions where hinted_shop_id = $1",
      [shop],
    )
    expect(suggestion).toEqual({ identification: "Ask [removed on request] at the door" })
    // Kept off this listing in any field, however it is written; another listing is not affected.
    expect(await proposeEdit(app, owner, shop, "description", "Ask MARIE  exemplaire.")).toBe(
      "erased",
    )
  })

  it("other personal data named before it reaches the listing is still kept off it", async () => {
    expect((await request("other", "Please never publish my private mobile.")).status).toBe(
      "received",
    )
    expect(
      await decideReport(
        app,
        editor,
        (await latest()).id,
        "approved",
        REASON,
        "",
        "",
        "+32 470 99 88 77",
      ),
    ).toMatchObject({ outcome: "done", changed: false })
    expect(await proposeEdit(app, owner, shop, "public_phone", "0470 99 88 77")).toBe("erased")
  })

  it("is scoped to the listing: the same number on another business stays, and its owner can propose it", async () => {
    const number = "+32 470 11 22 33"
    const [second] = await db.asAdmin<{ id: string }>(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo, public_phone,
                                 contact_permission_on, contact_source)
       values ($1, 'Demo Other Business', 'a0000000-0000-4000-8000-000000000001', 'city', 'published', true,
               $2, current_date, 'self_report') returning id`,
      [`${run}-second`, number],
    )
    try {
      await db.asAdmin(
        "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
        [second!.id, OWNER1],
      )
      // The same digits are a person's private number on this listing: erased here only.
      expect(
        (await request("other", "Please keep my private mobile off this listing.")).status,
      ).toBe("received")
      expect(
        await decideReport(app, editor, (await latest()).id, "approved", REASON, "", "", number),
      ).toMatchObject({ outcome: "done" })
      const [kept] = await db.asPublic<{ phone: string }>(
        "select public_phone as phone from public.public_shops where id = $1",
        [second!.id],
      )
      expect(kept).toEqual({ phone: number })
      expect(await proposeEdit(app, owner, second!.id, "public_phone", "0470 11 22 33")).toBe(
        "done",
      )
      expect(await proposeEdit(app, owner, shop, "public_phone", "0470 11 22 33")).toBe("erased")
    } finally {
      await db.asAdmin("delete from public.shops where id = $1", [second!.id])
    }
  })

  it("a named value the listing shows as its public phone is removed from it; town only is for other personal data", async () => {
    await db.asAdmin("update public.shops set public_phone = '+32 9 222 33 44' where id = $1", [
      shop,
    ])
    expect((await request("other", "The phone on the listing is my private number.")).status).toBe(
      "received",
    )
    const req = (await latest()).id
    expect(
      await decideReport(app, editor, req, "approved", REASON, "", "", "09 222 33 44"),
    ).toMatchObject({ outcome: "done", changed: true })
    expect(await published()).toMatchObject({ public_phone: null })
    // An email address too.
    await db.asAdmin(
      "update public.shops set public_email = 'marie.private@example.com' where id = $1",
      [shop],
    )
    expect((await request("other", "The email on the listing is my private address.")).status).toBe(
      "received",
    )
    expect(
      await decideReport(
        app,
        editor,
        (await latest()).id,
        "approved",
        REASON,
        "",
        "",
        "marie.private@example.com",
      ),
    ).toMatchObject({ outcome: "done", changed: true })
    expect(await published()).toMatchObject({ public_email: null })
    // Town only on a hidden listing deletes the point and keeps it hidden.
    await db.asAdmin(
      `update public.shops set location = extensions.st_point(3.73, 51.05, 4326)::extensions.geography,
                               location_precision = 'hidden' where id = $1`,
      [shop],
    )
    expect((await request("other", "The hidden location is my home.")).status).toBe("received")
    expect(
      await decideReport(app, editor, (await latest()).id, "approved", REASON, "", "", "", true),
    ).toMatchObject({ outcome: "done" })
    const [hidden] = await db.asAdmin<{ precision: string; point: boolean }>(
      "select location_precision as precision, location is not null as point from public.shops where id = $1",
      [shop],
    )
    expect(hidden).toEqual({ precision: "hidden", point: false })
    // Town only belongs to other personal data, never to another kind of request.
    expect(
      (await request("public_email", "Please remove the address info@example.com.")).status,
    ).toBe("received")
    expect(
      await decideReport(app, editor, (await latest()).id, "approved", REASON, "", "", "", true),
    ).toMatchObject({ outcome: "invalid" })
  })

  it("the app role reaches neither the key nor the hashes", async () => {
    for (const sql of ["select * from public.erasure_key", "select * from public.erased_details"])
      await expect(db.asApp(sql), sql).rejects.toMatchObject({ code: "42501" })
    for (const sql of [
      "select public.erase_detail(gen_random_uuid(), 'public_email', null, gen_random_uuid(), null, null, null, null, false)",
      "select public.erased_hash('x')",
      "select public.is_erased(gen_random_uuid(), 'x')",
      "select public.erasure_country(gen_random_uuid())",
    ])
      await expect(db.asApp(sql), sql).rejects.toMatchObject({ code: "42501" })
  })
})
