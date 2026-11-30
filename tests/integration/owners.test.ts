import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { FakeTransport } from "../../lib/mail/transport"
import {
  confirmDetails,
  ownerClaims,
  ownerShops,
  proposeEdit,
  type OwnerField,
} from "../../lib/owners"
import { decideReport, submitReport } from "../../lib/reports"
import { testDb } from "../support/db"
import { removeStaffAccounts, staffAccount, staffSession } from "../support/staff-session"

// Ticket 48 (FR-026, FR-027; TEST-SEAMS S3, S4; scenarios 5 and 6): owners act through lib/owners and the functions of
// migration 0018. An owner sees only their own listings; another owner, a stranger or a dead session is refused every
// call; a proposal never changes the public listing, and an editor's approval publishes it as a revision with today as
// the last owner update; a contact proposal publishes with the owner's permission and removes a contact detail stored
// without it; confirming dates the last owner update. D01 (U-OWNER1), D05 (U-OWNER2) and D07 (given to U-OWNER1 here),
// all put back afterwards; sessions carry this run's prefix.
const db = testDb()
const app = db.pools.app
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const [OWNER1, OWNER2, STRANGER] = [3, 4, 5].map(
  (n) => `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
)
const run = `t48-${Date.now()}`
const REASON = "Matches the shop's own website"
type Session = Awaited<ReturnType<typeof staffSession>>
let owner1: Session, owner2: Session, stranger: Session, editor: Session
let started = ""
type Listing = Record<string, string | null>
const original: Record<string, Listing> = {}
const COLUMNS =
  "description, website, public_email, public_phone, contact_permission_on::text, contact_source::text, last_owner_update_at::text"
const stored = (shop: string) =>
  db
    .asAdmin<Listing>(`select ${COLUMNS} from public.shops where id = $1`, [shop])
    .then((rows) => rows[0]!)
const published = (shop: string) =>
  db
    .asPublic<Listing>(
      "select description, website, public_email, public_phone, last_owner_update_at::text from public.public_shops where id = $1",
      [shop],
    )
    .then((rows) => rows[0]!)
const today = () =>
  db.asAdmin<{ d: string }>("select current_date::text as d").then((rows) => rows[0]!.d)
const pendingOf = (shop: string) =>
  db.asAdmin<{ id: string; field: string; suggested_value: string; owner_id: string }>(
    "select id, field, suggested_value, owner_id from public.reports where shop_id = $1 and status = 'pending' and owner_id is not null",
    [shop],
  )

beforeAll(async () => {
  ;[owner1, owner2, stranger] = await Promise.all(
    [OWNER1, OWNER2, STRANGER].map((user) => staffSession(db, run, user, { stepUp: false })),
  )
  editor = await staffAccount(db, run)
  started = (await db.asAdmin<{ now: string }>("select now()::text as now"))[0]!.now
  for (const shop of [D(1), D(5), D(7)]) original[shop] = await stored(shop)
  await db.asAdmin(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
    [D(7), OWNER1],
  )
})
afterAll(async () => {
  await db.asAdmin("delete from public.shop_memberships where shop_id = $1 and user_id = $2", [
    D(7),
    OWNER1,
  ])
  for (const [shop, row] of Object.entries(original))
    await db.asAdmin(
      `update public.shops set description = $2, website = $3, public_email = $4, public_phone = $5,
         contact_permission_on = $6::date, contact_source = $7::public.source_type, last_owner_update_at = $8::date
       where id = $1`,
      [
        shop,
        row.description,
        row.website,
        row.public_email,
        row.public_phone,
        row.contact_permission_on,
        row.contact_source,
        row.last_owner_update_at,
      ],
    )
  await db.asAdmin("delete from public.shop_revisions where created_at >= $1", [started])
  await db.asAdmin("delete from public.reports where created_at >= $1", [started])
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

describe("an owner's listings", () => {
  it("lists only the account's own listings, and nothing for a stranger (S4)", async () => {
    expect((await ownerShops(app, owner1))!.map((s) => s.id).sort()).toEqual([D(1), D(7)])
    expect((await ownerShops(app, owner2))!.map((s) => s.slug)).toEqual(["demo-letterpress-05"])
    expect(await ownerShops(app, stranger)).toEqual([])
    expect(await ownerClaims(app, stranger)).toEqual([])
    expect(await ownerShops(app, { ...owner1, sessionToken: "not-a-session" })).toBeNull()
  })

  it("tells the Proxy who manages a listing", async () => {
    const owns = (actor: Session, shop: string) =>
      app
        .query<{ owns: boolean }>("select public.owns_shop($1, $2, $3) as owns", [
          actor.userId,
          actor.sessionToken,
          shop,
        ])
        .then((r) => r.rows[0]!.owns)
    expect(await owns(owner1, D(1))).toBe(true)
    expect(await owns(owner2, D(1))).toBe(false)
    expect(await owns(stranger, D(1))).toBe(false)
  })
})

describe("proposing a change", () => {
  it("refuses another owner, a stranger and a dead session (scenario 5)", async () => {
    for (const actor of [owner2, stranger, { ...owner1, sessionToken: "forged" }])
      expect(await proposeEdit(app, actor, D(1), "description", "Hijacked description")).toBe(
        "refused",
      )
    expect(await pendingOf(D(1))).toEqual([])
  })

  it("keeps the public listing unchanged, shows it waiting, and replaces a waiting one (scenario 6)", async () => {
    const before = await published(D(1))
    expect(await proposeEdit(app, owner1, D(1), "description", "A first draft.")).toBe("done")
    expect(
      await proposeEdit(app, owner1, D(1), "description", "  Offset and digital since 1998.  "),
    ).toBe("done")
    expect(await published(D(1))).toEqual(before)
    const waiting = await pendingOf(D(1))
    expect(waiting).toMatchObject([
      { field: "description", suggested_value: "Offset and digital since 1998.", owner_id: OWNER1 },
    ])
    const [mine] = (await ownerShops(app, owner1))!.filter((s) => s.id === D(1))
    expect(mine!.pending).toEqual({ description: "Offset and digital since 1998." })
    const events = await db.asAdmin<{ actor: string; details: Record<string, unknown> }>(
      "select actor, details from public.audit_events where action = 'report.proposed' and details->>'report' = $1 order by id",
      [waiting[0]!.id],
    )
    expect(events.map((e) => [e.actor, e.details.replaced])).toEqual([
      [OWNER1, false],
      [OWNER1, true],
    ])
  })

  it("refuses a value the field cannot take, and a field an owner cannot propose", async () => {
    const bad: [OwnerField, string][] = [
      ["website", "http://169.254.169.254/"],
      ["website", "javascript:alert(1)"],
      ["public_email", "not an address"],
      ["public_phone", "call us"],
      ["description", "x".repeat(501)],
      ["description", "   "],
    ]
    for (const [field, value] of bad)
      expect(await proposeEdit(app, owner1, D(7), field, value), `${field} ${value}`).toBe(
        "invalid",
      )
    await expect(
      app.query("select public.propose_owner_edit($1, $2, $3, 'name', 'New name')", [
        owner1.userId,
        owner1.sessionToken,
        D(7),
      ]),
    ).rejects.toMatchObject({ code: "22023" })
    expect(await pendingOf(D(7))).toEqual([])
  })

  it("never lets a visitor's report name the contact fields", async () => {
    const result = await submitReport(
      D(7),
      {
        kind: "correction",
        field: "public_email",
        value: "x@example.com",
        evidence: "",
        details: "",
        email: "",
        notify: false,
        trap: "",
      },
      "198.51.100.48",
      {
        db: app,
        publicDb: db.pools.public,
        transport: new FakeTransport(),
        hmacSecret: process.env.ABUSE_HMAC_SECRET,
      },
    )
    expect(result.status).toBe("invalid")
    await expect(
      app.query(
        `insert into public.reports (id, shop_id, kind, field, suggested_value)
         values (gen_random_uuid(), $1, 'correction', 'public_email', 'x@example.com')`,
        [D(7)],
      ),
    ).rejects.toMatchObject({ code: "23514" })
  })
})

describe("an editor deciding an owner's proposal", () => {
  it("publishes it as a revision and dates the last owner update", async () => {
    const [waiting] = await pendingOf(D(1))
    expect(await decideReport(app, editor, waiting!.id, "approved", REASON, "")).toMatchObject({
      outcome: "done",
      changed: true,
    })
    expect(await published(D(1))).toMatchObject({
      description: "Offset and digital since 1998.",
      last_owner_update_at: await today(),
    })
    const revisions = await db.asAdmin(
      "select field, before, after from public.shop_revisions where report_id = $1",
      [waiting!.id],
    )
    expect(revisions).toEqual([
      {
        field: "description",
        before: original[D(1)]!.description,
        after: "Offset and digital since 1998.",
      },
    ])
  })

  // Ticket 93 (D-054): only an approved owner edit moves the last owner update; the editorial review and the evidence
  // dates are apart from it.
  it("leaves the last owner update alone on a rejection or a visitor's approved correction, and moves no other date", async () => {
    const [kept] = await db.asAdmin<{ checked: string | null }>(
      "select last_checked_at::text as checked from public.shops where id = $1",
      [D(7)],
    )
    await db.asAdmin(
      "update public.shops set last_owner_update_at = '2026-01-15', last_checked_at = '2026-02-01' where id = $1",
      [D(7)],
    )
    const dates = () =>
      db
        .asAdmin<Listing>(
          `select s.last_owner_update_at::text as owner, s.last_checked_at::text as checked,
                  (select string_agg(c.confirmed_at::text, ',' order by c.term_id)
                   from public.shop_capabilities c where c.shop_id = s.id) as evidence
           from public.shops s where s.id = $1`,
          [D(7)],
        )
        .then((rows) => rows[0]!)
    const before = await dates()
    try {
      expect(await proposeEdit(app, owner1, D(7), "description", "We print posters.")).toBe("done")
      const [waiting] = await pendingOf(D(7))
      expect((await decideReport(app, editor, waiting!.id, "rejected", REASON, "")).outcome).toBe(
        "done",
      )
      expect(await dates()).toEqual(before)
      const filed = await submitReport(
        D(7),
        {
          kind: "correction",
          field: "website",
          value: "https://www.example.com/copy-shop",
          evidence: "",
          details: "",
          email: "",
          notify: false,
          trap: "",
        },
        "198.51.100.49",
        {
          db: app,
          publicDb: db.pools.public,
          transport: new FakeTransport(),
          hmacSecret: process.env.ABUSE_HMAC_SECRET,
        },
      )
      expect(filed.status).toBe("received")
      const [correction] = await db.asAdmin<{ id: string }>(
        "select id from public.reports where shop_id = $1 and status = 'pending' and kind = 'correction' and owner_id is null",
        [D(7)],
      )
      expect(await decideReport(app, editor, correction!.id, "approved", REASON, "")).toMatchObject(
        {
          outcome: "done",
          changed: true,
        },
      )
      expect(await stored(D(7))).toMatchObject({ website: "https://www.example.com/copy-shop" })
      expect(await dates()).toEqual(before)
    } finally {
      // Back as the other tests expect D07: its own website, owner date and review date, and no revision of ours.
      await db.asAdmin(
        `delete from public.shop_revisions where shop_id = $1 and report_id in
           (select id from public.reports where shop_id = $1 and kind = 'correction' and owner_id is null
              and created_at >= $2)`,
        [D(7), started],
      )
      await db.asAdmin(
        "update public.shops set last_checked_at = $2::date, website = $3, last_owner_update_at = $4::date where id = $1",
        [D(7), kept!.checked, original[D(7)]!.website, original[D(7)]!.last_owner_update_at],
      )
    }
  })

  it("shows contact details only with the owner's permission, both together when one on file is not theirs (D-042)", async () => {
    // D07 has an email from another source and no permission: not public, and never returned to the owner.
    expect(await published(D(7))).toMatchObject({ public_email: null, public_phone: null })
    const [d7] = (await ownerShops(app, owner1))!.filter((s) => s.id === D(7))
    expect(d7).toMatchObject({ publicEmail: null, contactHeld: ["public_email"] })
    expect(await proposeEdit(app, owner1, D(7), "public_phone", "+32 9 123 45 67")).toBe("done")
    const [phone] = await pendingOf(D(7))
    // Alone it would show the email the owner never gave: not applied, nothing changes.
    expect(await decideReport(app, editor, phone!.id, "approved", REASON, "")).toMatchObject({
      outcome: "needs_both",
      changed: false,
    })
    expect(await stored(D(7))).toEqual(original[D(7)])
    // With the owner's email too, both apply together, with the owner's permission and source; nothing is deleted.
    expect(await proposeEdit(app, owner1, D(7), "public_email", "Hello@Copy-Shop-07.example")).toBe(
      "done",
    )
    expect(await decideReport(app, editor, phone!.id, "approved", REASON, "")).toMatchObject({
      outcome: "done",
      changed: true,
    })
    // Stored in E.164, read in the listing's country (geo-expansion ticket 06).
    expect(await published(D(7))).toMatchObject({
      public_phone: "+3291234567",
      public_email: "hello@copy-shop-07.example",
    })
    expect(await stored(D(7))).toMatchObject({
      contact_permission_on: await today(),
      contact_source: "self_report",
    })
    expect(await pendingOf(D(7))).toEqual([]) // the email proposal was decided with it
    const revisions = await db.asAdmin(
      "select field, before, after from public.shop_revisions where shop_id = $1 and created_at >= $2 order by id",
      [D(7), started],
    )
    expect(revisions).toEqual([
      {
        field: "public_email",
        before: original[D(7)]!.public_email,
        after: "hello@copy-shop-07.example",
      },
      { field: "public_phone", before: null, after: "+3291234567" },
    ])
    // Now both are the owner's: a new phone alone applies.
    expect(await proposeEdit(app, owner1, D(7), "public_phone", "+32 9 765 43 21")).toBe("done")
    const [next] = await pendingOf(D(7))
    expect((await decideReport(app, editor, next!.id, "approved", REASON, "")).outcome).toBe("done")
  })

  it("never applies a former owner's proposal, nor shows it to the next owner", async () => {
    expect(
      await proposeEdit(app, owner2, D(5), "public_email", "old-owner@letterpress.example"),
    ).toBe("done")
    const [old] = await pendingOf(D(5))
    // An override ends U-OWNER2's ownership and gives the listing to U-OWNER1 (ticket 39).
    await db.asAdmin("delete from public.shop_memberships where shop_id = $1", [D(5)])
    await db.asAdmin(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
      [D(5), OWNER1],
    )
    try {
      const [d5] = (await ownerShops(app, owner1))!.filter((s) => s.id === D(5))
      expect(d5!.pending).toEqual({})
      expect(await decideReport(app, editor, old!.id, "approved", REASON, "")).toMatchObject({
        outcome: "stale",
        changed: false,
      })
      expect((await published(D(5))).public_email).toBeNull()
      expect(
        await decideReport(app, editor, old!.id, "rejected", "No longer the owner", ""),
      ).toMatchObject({
        outcome: "done",
      })
      // The new owner's own proposal is theirs, beside nothing of the old one's.
      expect(
        await proposeEdit(app, owner1, D(5), "public_email", "new-owner@letterpress.example"),
      ).toBe("done")
      expect((await pendingOf(D(5))).map((r) => r.owner_id)).toEqual([OWNER1])
    } finally {
      await db.asAdmin("delete from public.shop_memberships where shop_id = $1", [D(5)])
      await db.asAdmin(
        "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'seed')",
        [D(5), OWNER2],
      )
      await db.asAdmin("delete from public.reports where shop_id = $1 and status = 'pending'", [
        D(5),
      ])
    }
  })

  it("shows the queue which reports are an owner's", async () => {
    expect(await proposeEdit(app, owner2, D(5), "website", "https://letterpress-05.example/")).toBe(
      "done",
    )
    const { staffReports } = await import("../../lib/reports")
    const queue = (await staffReports(app, editor))!
    expect(queue.find((r) => r.shopId === D(5) && r.status === "pending")).toMatchObject({
      owner: true,
      field: "website",
      suggestedValue: "https://letterpress-05.example/",
    })
  })
})

describe("confirming the details are current", () => {
  // Ticket 94 (D-058): confirming records the owner-confirmed date, never the owner-update date or another date.
  it("dates the owner's confirmation today, for the owner only, and moves no other date", async () => {
    await db.asAdmin(
      "update public.shops set last_owner_update_at = '2026-01-01', owner_confirmed_at = null where id = $1",
      [D(5)],
    )
    const dates = () =>
      db
        .asPublic<Listing>(
          `select last_owner_update_at::text as updated, owner_confirmed_at::text as confirmed,
                  last_checked_at::text as checked from public.public_shops where id = $1`,
          [D(5)],
        )
        .then((rows) => rows[0]!)
    const before = await dates()
    expect(await confirmDetails(app, owner1, D(5))).toBeNull()
    expect(await confirmDetails(app, stranger, D(5))).toBeNull()
    expect(await confirmDetails(app, { ...owner2, sessionToken: "dead" }, D(5))).toBeNull()
    expect(await dates()).toEqual(before)
    expect(await confirmDetails(app, owner2, D(5))).toBe(await today())
    expect(await dates()).toEqual({ ...before, confirmed: await today() })
    const [event] = await db.asAdmin<{ actor: string }>(
      "select actor from public.audit_events where action = 'listing.owner_confirmed' and details->>'shop' = $1 order by id desc limit 1",
      [D(5)],
    )
    expect(event).toEqual({ actor: OWNER2 }) // auditable, by the owner who confirmed
    await db.asAdmin("update public.shops set owner_confirmed_at = null where id = $1", [D(5)])
  })

  it("gives the app role no direct way to change a listing or file an owner's proposal", async () => {
    for (const sql of [
      `update public.shops set last_owner_update_at = current_date where id = '${D(1)}'`,
      `update public.shops set owner_confirmed_at = current_date where id = '${D(1)}'`,
      `insert into public.reports (id, shop_id, kind, field, suggested_value, owner_id)
       values (gen_random_uuid(), '${D(1)}', 'correction', 'description', 'x', '${OWNER1}')`,
    ])
      await expect(app.query(sql)).rejects.toMatchObject({ code: "42501" })
  })
})
