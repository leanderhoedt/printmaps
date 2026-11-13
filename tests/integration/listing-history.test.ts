import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  archiveListing,
  changeStatus,
  mergeListing,
  renameListing,
  type Actor,
} from "../../lib/listings"
import { decideReport } from "../../lib/reports"
import { listingAt } from "../../lib/shops/listing-status"
import { testDb } from "../support/db"
import { removeStaffAccounts, staffAccount } from "../support/staff-session"

// Ticket 31 (FR-019, FR-035; TEST-SEAMS S6 D16 and D20, S2 merge): what an old or duplicate address answers, through
// lib/shops/listing-status and the functions of migration 0030, on the fixtures and on listings this file makes (and
// deletes) so the fixtures stay as other tests expect them.
const db = testDb()
const app = db.pools.app
let EDITOR = "" // this file's own editor (staffAccount, beforeAll)
const OWNER1 = "c0000000-0000-4000-8000-000000000003"
const OWNER2 = "c0000000-0000-4000-8000-000000000004"
const GHENT = "a0000000-0000-4000-8000-000000000001"
const REASON = "The same shop, listed twice"
const run = `t31-${Date.now().toString(36)}`
let editor: Actor

beforeAll(async () => {
  editor = await staffAccount(db, run)
  EDITOR = editor.userId
})
afterAll(async () => {
  await db.asAdmin("delete from public.shops where slug like $1", [`${run}%`])
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

/** A listing of this run, in Ghent at city level, with a status; published ones get their catalogue number. */
async function listing(name: string, status = "published") {
  const [row] = await db.asAdmin<{ id: string; slug: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status)
     values ($1, $2, $3, 'city', $4) returning id, slug`,
    [`${run}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name, GHENT, status],
  )
  return row!
}
const statusOf = async (id: string) =>
  (
    await db.asAdmin<{ s: string; into: string | null }>(
      "select listing_status as s, merged_into as into from public.shops where id = $1",
      [id],
    )
  )[0]!

describe("what an address answers (S6)", () => {
  it("the fixtures: current, renamed, merged, archived, suppressed, draft and unknown slugs", async () => {
    expect(await listingAt("demo-print-house-01")).toEqual({ outcome: "published", target: null })
    // D01's slug before a rename, and D20 merged into D01: a 308 to D01.
    for (const slug of ["demo-print-house-one", "demo-merged-20"])
      expect(await listingAt(slug), slug).toEqual({
        outcome: "moved",
        target: "demo-print-house-01",
      })
    // D16 is archived: its slugs answer 410, current or past.
    for (const slug of ["demo-archived-16", "demo-archived-old-16"])
      expect(await listingAt(slug), slug).toEqual({ outcome: "gone", target: null })
    // A suppressed listing's slugs, a draft's, an unknown one and a malformed one: the same 404.
    for (const slug of [
      "demo-suppressed-15",
      "demo-suppressed-old-15",
      "demo-draft-17",
      "no-such-shop",
      "Not A Slug",
    ])
      expect(await listingAt(slug), slug).toBeNull()
  })

  it("the public role reads no history and no merge, only the resolver's answer", async () => {
    await expect(db.asPublic("select * from public.shop_slugs")).rejects.toMatchObject({
      code: "42501",
    })
    await expect(db.asPublic("select merged_into from public.shops")).rejects.toMatchObject({
      code: "42501",
    })
  })

  it("a slug is one listing's for ever: no other listing takes a past slug", async () => {
    await expect(
      db.asAdmin(
        `insert into public.shops (slug, name, place_id, location_precision, listing_status)
         values ('demo-print-house-one', 'Imposter', $1, 'city', 'draft')`,
        [GHENT],
      ),
    ).rejects.toMatchObject({ code: "23505" })
  })
})

describe("renaming (FR-019)", () => {
  it("moves the old slug to the past, which redirects to the new one; a past slug comes back", async () => {
    const shop = await listing("Rename Me")
    const renamed = await renameListing(app, editor, shop.id, shop.slug, `${run} Renamed`, REASON)
    expect(renamed).toEqual({ outcome: "done", slug: `${run}-renamed` })
    expect(await listingAt(shop.slug)).toEqual({ outcome: "moved", target: `${run}-renamed` })
    expect(await listingAt(`${run}-renamed`)).toEqual({ outcome: "published", target: null })
    const [revision] = await db.asAdmin<{ before: string; after: string }>(
      "select before, after from public.shop_revisions where shop_id = $1 and field = 'name'",
      [shop.id],
    )
    expect(revision).toEqual({ before: "Rename Me", after: `${run} Renamed` })
    // Back to the first name: the first slug is current again.
    expect(
      await renameListing(app, editor, shop.id, `${run}-renamed`, `${run} Rename Me`, REASON),
    ).toEqual({ outcome: "done", slug: shop.slug })
    expect(await listingAt(`${run}-renamed`)).toEqual({ outcome: "moved", target: shop.slug })
    // The slug the editor saw has changed: a conflict, nothing renamed.
    expect(await renameListing(app, editor, shop.id, `${run}-renamed`, "Other", REASON)).toEqual({
      outcome: "conflict",
      slug: undefined,
    })
  })

  it("keeps no past slug of a listing never published: that address never starts answering (D-061)", async () => {
    const draft = await listing("Draft Rename", "draft")
    const renamed = await renameListing(
      app,
      editor,
      draft.id,
      draft.slug,
      `${run} Draft Renamed`,
      REASON,
    )
    expect(renamed.outcome).toBe("done")
    await db.asAdmin("update public.shops set listing_status = 'published' where id = $1", [
      draft.id,
    ])
    expect(await listingAt(draft.slug)).toBeNull()
    expect(await listingAt(renamed.slug!)).toEqual({ outcome: "published", target: null })
  })

  it("numbers on past another listing's current or past slug", async () => {
    const shop = await listing("Numbered")
    // "Demo Print House One" would be D01's past slug.
    expect(
      await renameListing(app, editor, shop.id, shop.slug, "Demo Print House One", REASON),
    ).toEqual({ outcome: "done", slug: "demo-print-house-one-2" })
    await db.asAdmin("update public.shops set slug = $2 where id = $1", [
      shop.id,
      `${run}-numbered`,
    ])
    await db.asAdmin("delete from public.shop_slugs where shop_id = $1", [shop.id])
  })

  it("is staff only, never for a closed listing", async () => {
    const shop = await listing("Staff Only")
    expect(
      await renameListing(
        app,
        { ...editor, sessionToken: "forged" },
        shop.id,
        shop.slug,
        "X Y",
        REASON,
      ),
    ).toEqual({ outcome: "refused" })
    await db.asAdmin(
      "update public.shops set listing_status = 'archived', archived_at = now() where id = $1",
      [shop.id],
    )
    expect(await renameListing(app, editor, shop.id, shop.slug, `${run} New Name`, REASON)).toEqual(
      {
        outcome: "invalid",
      },
    )
  })
})

describe("merging (FR-035, S2)", () => {
  it("archives the duplicate, moves what the canonical listing lacks with its evidence, and redirects to it", async () => {
    const keep = await listing("Keep")
    const dup = await listing("Dup")
    await db.asAdmin(
      `insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, confirmed_at) values
         ($1, 'digital', 'in_house', 'owner_declared', '2026-09-01'),
         ($2, 'digital', 'outsourced', 'editor_verified', '2026-10-01'),
         ($2, 'foil', 'outsourced', 'editor_verified', '2026-10-02')`,
      [keep.id, dup.id],
    )
    await db.asAdmin(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
      [dup.id, OWNER1],
    )
    expect(await mergeListing(app, editor, dup.id, "published", keep.slug, REASON)).toEqual({
      outcome: "done",
      canonical: keep.id,
    })
    expect(await statusOf(dup.id)).toEqual({ s: "archived", into: keep.id })
    expect(await listingAt(dup.slug)).toEqual({ outcome: "moved", target: keep.slug })
    const caps = await db.asAdmin<{ shop_id: string; term_id: string; provision: string }>(
      `select shop_id, term_id, provision, evidence_level from public.shop_capabilities
       where shop_id in ($1, $2) order by shop_id = $1 desc, term_id`,
      [keep.id, dup.id],
    )
    // The canonical listing's own digital row stays; the duplicate's foil row moves whole; its digital row stays behind.
    expect(caps).toEqual([
      {
        shop_id: keep.id,
        term_id: "digital",
        provision: "in_house",
        evidence_level: "owner_declared",
      },
      {
        shop_id: keep.id,
        term_id: "foil",
        provision: "outsourced",
        evidence_level: "editor_verified",
      },
      {
        shop_id: dup.id,
        term_id: "digital",
        provision: "outsourced",
        evidence_level: "editor_verified",
      },
    ])
    const owners = await db.asAdmin<{ shop_id: string }>(
      "select shop_id from public.shop_memberships where user_id = $1 and shop_id in ($2, $3)",
      [OWNER1, keep.id, dup.id],
    )
    expect(owners).toEqual([{ shop_id: keep.id }])
    const [claimed] = await db.asAdmin<{ claim_status: string }>(
      "select claim_status from public.shops where id = $1",
      [keep.id],
    )
    expect(claimed!.claim_status).toBe("approved")
    const [event] = await db.asAdmin<{ actor: string; details: Record<string, unknown> }>(
      "select actor, details from public.audit_events where action = 'listing.merged' and details->>'shop' = $1",
      [dup.id],
    )
    expect(event).toMatchObject({
      actor: EDITOR,
      details: { into: keep.id, capabilities_moved: 1, owners_moved: 1, reason: REASON },
    })
    // A merged duplicate is never published again: suppressed (a privacy request), then restored, it is merged again.
    expect(await changeStatus(app, editor, dup.id, "archived", "Removal request")).toBe("done")
    expect(await listingAt(dup.slug)).toBeNull()
    expect(await changeStatus(app, editor, dup.id, "suppressed", REASON)).toBe("done")
    expect(await statusOf(dup.id)).toEqual({ s: "archived", into: keep.id })
    expect(await listingAt(dup.slug)).toEqual({ outcome: "moved", target: keep.slug })
  })

  it("answers as its canonical listing: the 404 while that one is suppressed, the 410 once it closes", async () => {
    const keep = await listing("Canon")
    const dup = await listing("Canon Dup")
    expect((await mergeListing(app, editor, dup.id, "published", keep.slug, REASON)).outcome).toBe(
      "done",
    )
    await db.asAdmin("update public.shops set listing_status = 'suppressed' where id = $1", [
      keep.id,
    ])
    expect(await listingAt(dup.slug)).toBeNull() // never a 410 that tells a suppressed listing apart
    await db.asAdmin("update public.shops set listing_status = 'published' where id = $1", [
      keep.id,
    ])
    expect(await archiveListing(app, editor, keep.id, "The shop has closed")).toBe("done")
    expect(await listingAt(dup.slug)).toEqual({ outcome: "gone", target: null })
  })

  it("never chains: what was merged into the duplicate follows it, and a merged listing is never the one kept", async () => {
    const keep = await listing("Chain Keep")
    const middle = await listing("Chain Middle")
    const first = await listing("Chain First")
    expect(
      (await mergeListing(app, editor, first.id, "published", middle.slug, REASON)).outcome,
    ).toBe("done")
    expect(
      (await mergeListing(app, editor, middle.id, "published", keep.slug, REASON)).outcome,
    ).toBe("done")
    expect(await statusOf(first.id)).toEqual({ s: "archived", into: keep.id })
    expect(await listingAt(first.slug)).toEqual({ outcome: "moved", target: keep.slug })
    // A closed listing cannot be kept, even suppressed since (a privacy request); nor a merged one.
    const closed = await listing("Chain Closed")
    expect(await archiveListing(app, editor, closed.id, "The shop has closed")).toBe("done")
    expect(await changeStatus(app, editor, closed.id, "archived", "Removal request")).toBe("done")
    const stray = await listing("Chain Stray")
    expect(
      (await mergeListing(app, editor, stray.id, "published", closed.slug, REASON)).outcome,
    ).toBe("invalid")
    // The middle one, suppressed (merged still), cannot be kept.
    expect(await changeStatus(app, editor, middle.id, "archived", "Removal request")).toBe("done")
    const other = await listing("Chain Other")
    expect(
      (await mergeListing(app, editor, other.id, "published", middle.slug, REASON)).outcome,
    ).toBe("invalid")
  })

  it("a duplicate never published stays the 404, as does one merged into a listing not public yet (D-061)", async () => {
    const keep = await listing("Keep Draft", "draft")
    const draft = await listing("Never Public", "draft")
    expect((await mergeListing(app, editor, draft.id, "draft", keep.slug, REASON)).outcome).toBe(
      "done",
    )
    expect(await listingAt(draft.slug)).toBeNull()
    const published = await listing("Was Public")
    expect(
      (await mergeListing(app, editor, published.id, "published", keep.slug, REASON)).outcome,
    ).toBe("done")
    expect(await listingAt(published.slug)).toBeNull()
  })

  it("waits for an editor when claims are pending or both listings have different owners", async () => {
    const keep = await listing("Owned Keep")
    const dup = await listing("Claimed Dup")
    await db.asAdmin(
      "insert into public.claims (shop_id, user_id, role, notes) values ($1, $2, 'owner', 'We run it')",
      [dup.id, OWNER2],
    )
    expect(await mergeListing(app, editor, dup.id, "published", keep.slug, REASON)).toEqual({
      outcome: "claims",
      canonical: undefined,
    })
    await db.asAdmin("delete from public.claims where shop_id = $1", [dup.id])
    await db.asAdmin(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test'), ($3, $4, 'test')",
      [keep.id, OWNER1, dup.id, OWNER2],
    )
    expect((await mergeListing(app, editor, dup.id, "published", keep.slug, REASON)).outcome).toBe(
      "owners",
    )
    expect(await statusOf(dup.id)).toEqual({ s: "published", into: null })
  })

  it("refuses a suppressed duplicate, the listing itself, an archived or unknown one, and a stranger", async () => {
    const keep = await listing("Refuse Keep")
    const dup = await listing("Refuse Dup")
    expect((await mergeListing(app, editor, dup.id, "published", dup.slug, REASON)).outcome).toBe(
      "invalid",
    )
    expect(
      (await mergeListing(app, editor, dup.id, "published", "demo-archived-16", REASON)).outcome,
    ).toBe("invalid")
    expect(
      (await mergeListing(app, editor, dup.id, "published", "no-such-shop", REASON)).outcome,
    ).toBe("invalid")
    expect(
      (
        await mergeListing(
          app,
          { ...editor, sessionToken: "forged" },
          dup.id,
          "published",
          keep.slug,
          REASON,
        )
      ).outcome,
    ).toBe("refused")
    // The status the editor saw has changed: a conflict.
    expect((await mergeListing(app, editor, dup.id, "draft", keep.slug, REASON)).outcome).toBe(
      "conflict",
    )
    await db.asAdmin("update public.shops set listing_status = 'suppressed' where id = $1", [
      dup.id,
    ])
    // Suppressed is not a status a merge starts from (its 404 must stay).
    await expect(
      app.query("select * from public.merge_listing($1, $2, $3, 'suppressed', $4, $5)", [
        editor.userId,
        editor.sessionToken,
        dup.id,
        keep.slug,
        REASON,
      ]),
    ).rejects.toMatchObject({ code: "22023" })
  })
})

describe("closing (FR-019)", () => {
  it("archives a published listing: 410 without its name; a privacy suppression then makes it the 404", async () => {
    const shop = await listing("Closing Down")
    expect(await archiveListing(app, editor, shop.id, "The shop has closed")).toBe("done")
    expect(await listingAt(shop.slug)).toEqual({ outcome: "gone", target: null })
    expect(await archiveListing(app, editor, shop.id, "The shop has closed")).toBe("conflict")
    const [event] = await db.asAdmin<{ details: Record<string, string> }>(
      "select details from public.audit_events where action = 'listing.archived' and details->>'shop' = $1",
      [shop.id],
    )
    expect(event!.details).toMatchObject({
      from: "published",
      to: "archived",
      reason: "The shop has closed",
    })
    expect(await changeStatus(app, editor, shop.id, "archived", "Removal request")).toBe("done")
    expect(await listingAt(shop.slug)).toBeNull()
  })

  it("closes only published listings, and only for staff", async () => {
    const draft = await listing("Draft Close", "draft")
    expect(await archiveListing(app, editor, draft.id, "The shop has closed")).toBe("conflict")
    const shop = await listing("Stranger Close")
    expect(
      await archiveListing(
        app,
        { ...editor, sessionToken: "forged" },
        shop.id,
        "The shop has closed",
      ),
    ).toBe("refused")
    await expect(
      app.query(
        "update public.shops set listing_status = 'archived', archived_at = now() where id = $1",
        [shop.id],
      ),
    ).rejects.toMatchObject({ code: "42501" })
  })
})

describe("removal and privacy requests (ticket 47)", () => {
  const request = async (shop: string) =>
    (
      await db.asAdmin<{ id: string }>(
        `insert into public.reports (shop_id, kind, requester_email, details)
         values ($1, 'removal_privacy', 'requester@example.test', 'Please take this listing down') returning id`,
        [shop],
      )
    )[0]!.id

  it("closing and merging wait while one is open", async () => {
    const shop = await listing("Removal Wait")
    const keep = await listing("Removal Keep")
    await request(shop.id)
    expect(await archiveListing(app, editor, shop.id, "The shop has closed")).toBe("reports")
    expect((await mergeListing(app, editor, shop.id, "published", keep.slug, REASON)).outcome).toBe(
      "reports",
    )
    expect(await statusOf(shop.id)).toEqual({ s: "published", into: null })
  })

  it("hides a closed listing as a public one: the 404, never the 410", async () => {
    const shop = await listing("Removal Closed")
    expect(await archiveListing(app, editor, shop.id, "The shop has closed")).toBe("done")
    const report = await request(shop.id)
    const [hidden] = await app
      .query<{ outcome: string }>("select public.hide_for_removal($1, $2, $3, $4) as outcome", [
        editor.userId,
        editor.sessionToken,
        report,
        "Privacy request",
      ])
      .then((r) => r.rows)
    expect(hidden!.outcome).toBe("done")
    expect(await listingAt(shop.slug)).toBeNull()
  })

  it("a rejected request that hid a closed listing returns it to closed: the 410 again, never the profile", async () => {
    const shop = await listing("Removal Rejected")
    expect(await archiveListing(app, editor, shop.id, "The shop has closed")).toBe("done")
    const report = await request(shop.id)
    await app.query("select public.hide_for_removal($1, $2, $3, $4)", [
      editor.userId,
      editor.sessionToken,
      report,
      "Privacy request",
    ])
    expect(await listingAt(shop.slug)).toBeNull()
    const decided = await decideReport(
      app,
      editor,
      report,
      "rejected",
      "Not the requester's data",
      "",
    )
    expect(decided.outcome).toBe("done")
    expect(await statusOf(shop.id)).toEqual({ s: "archived", into: null })
    expect(await listingAt(shop.slug)).toEqual({ outcome: "gone", target: null })
  })
})
