import { createHash } from "node:crypto"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { changeStatus, mergeListing, privacyState, reviewRepublication } from "../../lib/listings"
import { FakeTransport } from "../../lib/mail/transport"
import { seenOf } from "../../lib/imports/preview"
import { proposeEdit, requestRemoval } from "../../lib/owners"
import {
  decideReport,
  hideForRemoval,
  submitReport,
  type ReportDeps,
  type ReportInput,
} from "../../lib/reports"
import { testDb } from "../support/db"
import {
  removeStaffAccounts,
  runPrefix,
  staffAccount,
  staffSession,
  verifiedAccount,
} from "../support/staff-session"

// D-068 (owner, 2026-11-13; migration 0038): an approved privacy removal is not restorable by an ordinary restore.
// Ordinary suppression restores as before; a request about the whole listing, or one that hid it, holds a manual
// restore until it is decided (its own rejection restores); an approved removal locks the listing against restore,
// merges and imports until an admin's documented review; erased details never return. On a listing of this file's own.
const db = testDb()
const app = db.pools.app
const PREFIX = runPrefix("d068")
const OWNER = "c0000000-0000-4000-8000-000000000004"
const GHENT = "a0000000-0000-4000-8000-000000000001"
const REASON = "The person asked to be removed and the listing names them"
const PHONE = "+32 9 265 00 00" // a test fixture in an allocated range (ticket 06 reads numbers with full metadata)
let editor: Awaited<ReturnType<typeof staffAccount>>
let admin: Awaited<ReturnType<typeof staffAccount>>
let owner: Awaited<ReturnType<typeof staffSession>>
let shop = ""
let slug = ""
let started = ""
let client = 0

const deps = (): ReportDeps => ({
  db: app,
  publicDb: db.pools.public,
  transport: new FakeTransport(),
  hmacSecret: process.env.ABUSE_HMAC_SECRET,
})
const request = (fields: Partial<ReportInput> = {}, target = shop) =>
  submitReport(
    target,
    {
      kind: "removal_privacy",
      field: "",
      value: "",
      evidence: "",
      details: "Please remove this listing: it names me.",
      email: `${PREFIX}@example.test`,
      notify: false,
      trap: "",
      ...fields,
    },
    `198.51.100.${(++client % 200) + 20}`,
    deps(),
  )
/** Another published listing of this file's own. */
const listing = async (tag: string) => {
  const slugOf = `${PREFIX}-${tag}`
  const website = `https://${slugOf}.example/`
  const name = `Demo Privacy Lock ${tag}`
  const [row] = await db.asAdmin<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo, website)
     values ($1, $2, $3, 'city', 'published', true, $4) returning id`,
    [slugOf, name, GHENT, website],
  )
  return { id: row!.id, slug: slugOf, name, website }
}
const source = {
  name: `${PREFIX} source`,
  type: "other",
  url: null,
  licence: "Test fixtures",
  acquisition: "Written for the tests",
  captured: "2026-11-01",
  attribution: "Print Shop Atlas tests",
  allowedUse: "Labelled synthetic rows, written for these tests.",
}
const latest = async (target = shop) =>
  (
    await db.asAdmin<{ id: string }>(
      "select id from public.reports where shop_id = $1 order by created_at desc limit 1",
      [target],
    )
  )[0]!.id
const status = async () =>
  (
    await db.asAdmin<{ status: string }>(
      "select listing_status as status from public.shops where id = $1",
      [shop],
    )
  )[0]!.status

beforeAll(async () => {
  editor = await staffAccount(db, PREFIX)
  admin = await staffAccount(db, PREFIX, "admin")
  owner = await staffSession(db, PREFIX, OWNER, { stepUp: false })
  started = (await db.asAdmin<{ now: string }>("select now()::text as now"))[0]!.now
  slug = `${PREFIX}-shop`
  const [row] = await db.asAdmin<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo, website,
                               public_phone, contact_permission_on, contact_source, description)
     values ($1, 'Demo Privacy Lock Shop', $2, 'city', 'published', true, $3, $4, current_date, 'self_report',
             'Risograph and binding.')
     returning id`,
    [slug, GHENT, `https://${PREFIX}.example/`, PHONE],
  )
  shop = row!.id
  await db.asAdmin(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
    [shop, OWNER],
  )
  await db.asAdmin("delete from public.nomination_requests")
})
afterAll(async () => {
  await db.asAdmin(
    "delete from public.shops where import_batch_id in (select b.id from public.import_batches b join public.sources o on o.id = b.source_id where o.name = $1)",
    [`${PREFIX} source`],
  )
  await db.asAdmin("delete from public.shops where slug like $1", [`${PREFIX}%`])
  const source = "select id from public.sources where name = $1"
  await db.asAdmin(`delete from public.import_batches where source_id in (${source})`, [
    `${PREFIX} source`,
  ])
  await db.asAdmin(`delete from public.sources where name = $1`, [`${PREFIX} source`])
  await db.asAdmin("delete from public.reports where created_at >= $1 and shop_id is null", [
    started,
  ])
  await db.asAdmin("delete from public.nomination_requests")
  await db.asAdmin("delete from auth.session where token like $1", [`${PREFIX}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

describe("D-068: privacy removals", () => {
  it("an ordinary suppression is restored by an editor, as before", async () => {
    expect(
      await changeStatus(app, editor, shop, "published", "Moderation: checking a report"),
    ).toBe("done")
    expect(await privacyState(app, editor, shop)).toBeNull()
    expect(await changeStatus(app, editor, shop, "suppressed", "Checked: fine")).toBe("done")
  })

  it("a waiting request holds a manual restore; its own rejection restores the listing it hid", async () => {
    expect((await request()).status).toBe("received")
    const req = await latest()
    expect(await hideForRemoval(app, editor, req, "Hidden while deciding")).toBe("done")
    expect(await privacyState(app, editor, shop)).toBe("open")
    expect(await changeStatus(app, editor, shop, "suppressed", "Restoring by hand")).toBe(
      "removal_open",
    )
    expect(
      await decideReport(app, editor, req, "rejected", "The listing is the business's own", ""),
    ).toMatchObject({ outcome: "done", changed: true })
    expect(await status()).toBe("published")
  })

  it("two editors deciding one request at once: one decision counts, and the listing follows it", async () => {
    expect((await request()).status).toBe("received")
    const req = await latest()
    const both = await Promise.all([
      decideReport(app, editor, req, "approved", REASON, ""),
      decideReport(app, admin, req, "rejected", "Not a person's data", ""),
    ])
    const done = both.filter((d) => d.outcome === "done")
    expect(done).toHaveLength(1)
    const [{ decision }] = (await db.asAdmin<{ decision: string }>(
      "select status as decision from public.reports where id = $1",
      [req],
    )) as [{ decision: string }]
    expect(await status()).toBe(decision === "approved" ? "suppressed" : "published")
    if (decision === "rejected") {
      // Leave the listing as the next case expects it: a request approved.
      expect((await request()).status).toBe("received")
      await decideReport(app, editor, await latest(), "approved", REASON, "")
    }
  })

  it("an approved removal locks the listing: no restore, no merge into it, no import of it, until an admin's review", async () => {
    expect(await status()).toBe("suppressed")
    expect(await privacyState(app, editor, shop)).toBe("removed")
    for (const who of [editor, admin])
      expect(await changeStatus(app, who, shop, "suppressed", "Publishing it again")).toBe(
        "privacy_removed",
      )
    // A merge into it is refused (a duplicate would join, and later lead to, a removed listing).
    const [draft] = await db.asAdmin<{ id: string }>(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
       values ($1, 'Demo Privacy Lock Shop BV', $2, 'city', 'draft', true) returning id`,
      [`${PREFIX}-draft`, GHENT],
    )
    expect(await mergeListing(app, editor, draft!.id, "draft", slug, "The same business")).toEqual({
      outcome: "target_removed",
      canonical: undefined,
    })
    // An import row that may be it (its website) is skipped, before anything else is decided.
    const rows = [
      {
        n: 2,
        name: "Demo Privacy Lock Shop",
        place: "ghent",
        website: `https://${PREFIX}.example/`,
      },
    ]
    const [batch] = await db.asApp<{ created: number; skipped: { n: number; reason: string }[] }>(
      "select created, skipped from public.import_apply($1, $2, $3, $4, $5, $6, $7)",
      [
        editor.userId,
        editor.sessionToken,
        JSON.stringify({
          name: `${PREFIX} source`,
          type: "other",
          url: null,
          licence: "Test fixtures",
          acquisition: "Written for the tests",
          captured: "2026-11-01",
          attribution: "Print Shop Atlas tests",
          allowedUse: "Labelled synthetic rows, written for these tests.",
        }),
        createHash("sha256").update(PREFIX).digest("hex"),
        JSON.stringify(rows),
        "{}",
        createHash("sha256").update(`${PREFIX}-key`).digest("hex"),
      ],
    )
    expect(batch).toEqual({ created: 0, skipped: [{ n: 2, reason: "privacy_removed" }] })
    // The review: admins only, with a documented reason; it publishes nothing.
    expect(await reviewRepublication(app, editor, shop, "An editor's review does not count")).toBe(
      "refused",
    )
    expect(await reviewRepublication(app, admin, shop, "Too short")).toBe("invalid")
    expect(
      await reviewRepublication(app, admin, shop, "The requester withdrew the request in writing"),
    ).toBe("done")
    expect(await status()).toBe("suppressed")
    expect(await privacyState(app, editor, shop)).toBeNull()
    expect(
      await changeStatus(app, editor, shop, "suppressed", "Republished after the review"),
    ).toBe("done")
  })

  it("an erased detail never returns with a republished listing, in its fields, its history or a proposal", async () => {
    expect(
      (await request({ field: "public_phone", details: "This is my private phone." })).status,
    ).toBe("received")
    expect(await decideReport(app, editor, await latest(), "approved", REASON, "")).toMatchObject({
      outcome: "done",
    })
    // Then the whole listing is removed and, after a review, republished.
    expect((await request()).status).toBe("received")
    await decideReport(app, editor, await latest(), "approved", REASON, "")
    await reviewRepublication(app, admin, shop, "Confirmed with the business by phone today")
    expect(
      await changeStatus(app, editor, shop, "suppressed", "Republished after the review"),
    ).toBe("done")
    const [listing] = await db.asAdmin<{ phone: string | null }>(
      "select public_phone as phone from public.shops where id = $1",
      [shop],
    )
    expect(listing!.phone).toBeNull()
    const history = await db.asAdmin<{ text: string }>(
      "select (to_jsonb(r))::text as text from public.shop_revisions r where shop_id = $1",
      [shop],
    )
    for (const { text } of history) expect(text).not.toContain("265 00 00")
    expect(await proposeEdit(app, owner, shop, "public_phone", PHONE)).toBe("erased")
  })

  it("the trail names kinds, ids and reasons, never a removed value", async () => {
    const events = await db.asAdmin<{ action: string; details: Record<string, unknown> }>(
      `select action, details from public.audit_events
       where at >= $1 and action in ('listing.restore_refused', 'listing.republication_reviewed')
         and details ->> 'shop' = $2 order by id`,
      [started, shop],
    )
    expect(events.map((e) => e.action)).toEqual(
      expect.arrayContaining(["listing.restore_refused", "listing.republication_reviewed"]),
    )
    for (const e of events) expect(JSON.stringify(e.details)).not.toContain("265 00 00")
  })

  it("the lock outlives its request: when the owner who asked is forgotten, the listing stays removed", async () => {
    const other = await listing("owned")
    const person = await verifiedAccount(db, PREFIX, `${PREFIX}-owner@example.test`)
    await db.asAdmin(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
      [other.id, person.userId],
    )
    expect(await requestRemoval(app, person, other.id, "Please remove this listing of mine.")).toBe(
      "done",
    )
    const [{ id }] = (await db.asAdmin<{ id: string }>(
      "select id from public.reports where shop_id = $1 and kind = 'removal_privacy'",
      [other.id],
    )) as [{ id: string }]
    expect(await decideReport(app, editor, id, "approved", REASON, "")).toMatchObject({
      outcome: "done",
    })
    // The retention job forgets the account (forget_account); the request goes with it, the removal does not.
    await db.asAdmin('delete from auth."user" where id = $1', [person.userId])
    expect(await db.asAdmin("select from public.reports where id = $1", [id])).toEqual([])
    expect(await changeStatus(app, editor, other.id, "suppressed", "Publishing it again")).toBe(
      "privacy_removed",
    )
    // A review's reason may not name a value erased from the listing.
    await db.asAdmin(
      `insert into public.erased_details (shop_id, field, value_hash, words)
       select $1, 'description', public.erased_hash(w), cardinality(string_to_array(w, ' '))
       from public.erased_words('Piet Example', 'BE') w`,
      [other.id],
    )
    expect(
      await reviewRepublication(app, admin, other.id, "Confirmed with Piet Example by phone today"),
    ).toBe("names_detail")
    // An import row the editor says is a different business is imported; one said to be the same is not.
    const rows = [{ n: 2, name: other.name, place: "ghent", website: other.website }]
    const [{ candidates }] = (await db.asApp<{ candidates: { id: string }[] }>(
      "select candidates from public.import_check($1, $2, $3)",
      [editor.userId, editor.sessionToken, JSON.stringify(rows)],
    )) as [{ candidates: { id: string }[] }]
    const seen = seenOf(
      candidates.map((c) => c.id),
      [],
    )!
    for (const [choice, expected] of [
      ["location", { created: 0, skipped: [{ n: 2, reason: "privacy_removed" }] }],
      ["business", { created: 1, skipped: [] }],
    ] as const) {
      const [batch] = await db.asApp<{ created: number; skipped: unknown[] }>(
        "select created, skipped from public.import_apply($1, $2, $3, $4, $5, $6, $7)",
        [
          editor.userId,
          editor.sessionToken,
          JSON.stringify(source),
          createHash("sha256").update(`${PREFIX}-${choice}`).digest("hex"),
          JSON.stringify(rows),
          JSON.stringify({ 2: { choice, seen } }),
          createHash("sha256").update(`${PREFIX}-${choice}-key`).digest("hex"),
        ],
      )
      expect(batch).toEqual(expected)
    }
  })

  it("a merge into a listing with a request waiting about it is refused until the request is decided", async () => {
    const kept = await listing("kept")
    const [dup] = await db.asAdmin<{ id: string }>(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
       values ($1, 'Demo Privacy Lock Kept BV', $2, 'city', 'draft', true) returning id`,
      [`${PREFIX}-kept-dup`, GHENT],
    )
    expect((await request({}, kept.id)).status).toBe("received")
    expect(
      await mergeListing(app, editor, dup!.id, "draft", kept.slug, "The same business"),
    ).toEqual({
      outcome: "target_reports",
      canonical: undefined,
    })
  })

  it("only an approved whole-listing request locks: a hidden-then-approved one does, a rejected or detail one never; two reviews at once count once", async () => {
    const removals = (id: string) =>
      db.asAdmin("select from public.privacy_removals where shop_id = $1", [id])
    const hidden = await listing("hidden")
    expect((await request({}, hidden.id)).status).toBe("received")
    const first = await latest(hidden.id)
    expect(await hideForRemoval(app, editor, first, "Hidden while deciding")).toBe("done")
    await decideReport(app, editor, first, "approved", REASON, "")
    expect(await removals(hidden.id)).toHaveLength(1)
    const other = await listing("rejected")
    expect((await request({}, other.id)).status).toBe("received")
    await decideReport(
      app,
      editor,
      await latest(other.id),
      "rejected",
      "The listing is the business's own",
      "",
    )
    expect(await removals(other.id)).toHaveLength(0)
    const both = await Promise.all([
      reviewRepublication(app, admin, hidden.id, "The requester withdrew the request in writing"),
      reviewRepublication(app, admin, hidden.id, "The requester withdrew the request in writing"),
    ])
    expect(both.sort()).toEqual(["done", "none"])
  })
})
