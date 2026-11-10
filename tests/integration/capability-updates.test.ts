import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  checkCapability,
  decideCapabilityProposal,
  ownerCapabilities,
  ownerCapabilityProposal,
  proposeCapabilities,
  staffCapabilities,
  staffCapabilityProposals,
  withdrawCapabilityCheck,
} from "../../lib/capability-updates"
import { mergeListing, type Actor } from "../../lib/listings"
import { testDb } from "../support/db"
import { staffSession } from "../support/staff-session"

// Ticket 51 (FR-026, FR-029, FR-015; spec §8 scenario 6; TEST-SEAMS S3, S4): owners propose capabilities, editors
// approve them as "Owner reported" and check them against evidence as "Editor checked"; a withdrawn check puts the row
// back as it was. Through lib/capability-updates and migration 0031, on a published listing this file makes for
// U-OWNER1 (and deletes), so the fixtures' labels stay as other tests read them.
const db = testDb()
const app = db.pools.app
const user = (n: number) => `c0000000-0000-4000-8000-00000000000${n}`
const [OWNER1, OWNER2, EDITOR] = [user(3), user(4), user(2)]
const GHENT = "a0000000-0000-4000-8000-000000000001"
const SOURCE = "b0000000-0000-4000-8000-000000000001"
const REASON = "Matches the shop's own website"
const run = `t51-${Date.now().toString(36)}`
let shop: string
let owner: Actor
let other: Actor
let editor: Actor

beforeAll(async () => {
  ;[owner, other, editor] = [
    await staffSession(db, run, OWNER1, { stepUp: false }),
    await staffSession(db, run, OWNER2, { stepUp: false }),
    await staffSession(db, run, EDITOR),
  ]
  const [row] = await db.asAdmin<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location_precision, listing_status)
     values ($1, 'Capability Test Shop', $2, 'city', 'published') returning id`,
    [run, GHENT],
  )
  shop = row!.id
  await db.asAdmin(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
    [shop, OWNER1],
  )
  await db.asAdmin(
    `insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, source_id, confirmed_at)
     values ($1, 'offset_sheetfed', 'in_house', 'imported', $2, '2026-08-01'),
            ($1, 'digital', 'in_house', 'owner_declared', null, '2026-09-01')`,
    [shop, SOURCE],
  )
})
afterAll(async () => {
  await db.asAdmin("delete from public.shops where id = $1", [shop])
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await db.asAdmin("delete from public.staff_factors where user_id = $1", [EDITOR])
  await db.end()
})

/** What the public profile reads for the listing (the projection), term by term. */
const publicRows = () =>
  db.asPublic<{ term_id: string; provision: string; evidence_level: string; confirmed_at: string }>(
    `select term_id, provision, evidence_level, confirmed_at::text from public.public_shop_capabilities
     where shop_id = $1 order by term_id`,
    [shop],
  )
const today = new Date().toISOString().slice(0, 10)

describe("an owner's capability update (scenario 6)", () => {
  it("is a pending proposal of only what differs; the public profile is unchanged until an editor decides", async () => {
    const before = await publicRows()
    expect(
      await proposeCapabilities(app, owner, shop, {
        offset_sheetfed: "outsourced", // was in-house
        digital: "in_house", // unchanged: left out
        foil: "in_house", // new
        die_cutting: null, // not offered, and not listed: left out
      }),
    ).toBe("sent")
    expect(await ownerCapabilityProposal(app, owner, shop)).toMatchObject({
      changes: { offset_sheetfed: "outsourced", foil: "in_house" },
    })
    expect(await publicRows()).toEqual(before)
    const queue = (await staffCapabilityProposals(app, editor))!.filter((p) => p.shopId === shop)
    expect(queue).toEqual([
      expect.objectContaining({
        shopName: "Capability Test Shop",
        changes: { offset_sheetfed: "outsourced", foil: "in_house" },
      }),
    ])
  })

  it("is the owner's alone; it never names an evidence level, an inactive term or a client type", async () => {
    expect(await proposeCapabilities(app, other, shop, { foil: "in_house" })).toBe("refused")
    expect(
      await proposeCapabilities(app, { ...owner, sessionToken: "forged" }, shop, {
        foil: "in_house",
      }),
    ).toBe("refused")
    for (const wanted of [
      { risograph: "in_house" }, // not active
      { trade_only: "in_house" }, // a client type
      { foil: "verified" },
      { foil: { evidence_level: "editor_verified" } },
      { "no-such-term": "in_house" },
    ])
      expect(
        await proposeCapabilities(app, owner, shop, wanted as never),
        JSON.stringify(wanted),
      ).toBe("invalid")
    // S4: the app role cannot write a capability or an evidence level itself.
    await expect(
      app.query(
        "update public.shop_capabilities set evidence_level = 'editor_verified' where shop_id = $1",
        [shop],
      ),
    ).rejects.toMatchObject({ code: "42501" })
    expect(await ownerCapabilities(app, other, shop)).toBeNull()
  })

  it("after approval reads Owner reported today, never Editor checked; a revision and the last owner update follow", async () => {
    const [proposal] = (await staffCapabilityProposals(app, editor))!.filter(
      (p) => p.shopId === shop,
    )
    expect(
      (await decideCapabilityProposal(app, editor, proposal!.id, "approved", REASON)).outcome,
    ).toBe("done")
    expect(await publicRows()).toEqual([
      {
        term_id: "digital",
        provision: "in_house",
        evidence_level: "owner_declared",
        confirmed_at: "2026-09-01",
      },
      {
        term_id: "foil",
        provision: "in_house",
        evidence_level: "owner_declared",
        confirmed_at: today,
      },
      {
        term_id: "offset_sheetfed",
        provision: "outsourced",
        evidence_level: "owner_declared",
        confirmed_at: today,
      },
    ])
    const revisions = await db.asAdmin<{ before: string | null; after: string }>(
      "select before, after from public.shop_revisions where shop_id = $1 and field = 'capability' order by after",
      [shop],
    )
    expect(revisions).toEqual([
      { before: null, after: `foil: in_house (owner_declared, ${today})` },
      {
        before: "offset_sheetfed: in_house (imported, 2026-08-01)",
        after: `offset_sheetfed: outsourced (owner_declared, ${today})`,
      },
    ])
    const [listing] = await db.asAdmin<{ day: string }>(
      "select last_owner_update_at::text as day from public.shops where id = $1",
      [shop],
    )
    expect(listing!.day).toBe(today)
    expect(
      (await decideCapabilityProposal(app, editor, proposal!.id, "rejected", REASON)).outcome,
    ).toBe("conflict")
  })

  it("a stranger to the queue cannot decide; a rejection changes nothing", async () => {
    expect(await proposeCapabilities(app, owner, shop, { foil: "outsourced" })).toBe("sent")
    const [proposal] = (await staffCapabilityProposals(app, editor))!.filter(
      (p) => p.shopId === shop,
    )
    expect(
      (
        await decideCapabilityProposal(
          app,
          { ...editor, sessionToken: "forged" },
          proposal!.id,
          "approved",
          REASON,
        )
      ).outcome,
    ).toBe("refused")
    expect(await staffCapabilityProposals(app, owner)).toBeNull()
    const before = await publicRows()
    expect(
      await decideCapabilityProposal(
        app,
        editor,
        proposal!.id,
        "rejected",
        "Not what the website says",
      ),
    ).toEqual({ outcome: "done", shop })
    expect(await publicRows()).toEqual(before)
  })

  it("sending the listing as it is drops a waiting proposal", async () => {
    expect(await proposeCapabilities(app, owner, shop, { foil: "unknown" })).toBe("sent")
    expect(await proposeCapabilities(app, owner, shop, { foil: "in_house" })).toBe("unchanged")
    expect(await ownerCapabilityProposal(app, owner, shop)).toBeUndefined()
  })
})

describe("an editor's documented check", () => {
  it("makes Editor checked today with its evidence, counted as reviewed; withdrawing it puts the row back exactly", async () => {
    // An imported row with its source, so the withdrawal must restore level, date and source.
    await db.asAdmin(
      `insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, source_id, confirmed_at)
       values ($1, 'binding', 'outsourced', 'imported', $2, '2026-07-15')`,
      [shop, SOURCE],
    )
    expect(
      await checkCapability(
        app,
        editor,
        shop,
        "binding",
        "outsourced",
        "http://localhost/evidence",
        "",
      ),
    ).toBe("invalid")
    expect(
      await checkCapability(
        app,
        editor,
        shop,
        "die_cutting",
        "in_house",
        "https://example.com/a",
        "",
      ),
    ).toBe(
      "invalid", // the listing has no die cutting
    )
    expect(
      await checkCapability(
        app,
        editor,
        shop,
        "binding",
        "outsourced",
        "https://example.com/brochure.pdf",
        "Page 4",
      ),
    ).toBe("done")
    expect((await publicRows()).find((r) => r.term_id === "binding")).toMatchObject({
      evidence_level: "editor_verified",
      confirmed_at: today,
    })
    const staffView = (await staffCapabilities(app, editor, shop))!.find(
      (c) => c.termId === "binding",
    )
    expect(staffView!.check).toMatchObject({
      url: "https://example.com/brochure.pdf",
      note: "Page 4",
    })
    expect(
      await checkCapability(
        app,
        editor,
        shop,
        "binding",
        "outsourced",
        "https://example.com/b",
        "",
      ),
    ).toBe("conflict")
    expect(await staffCapabilities(app, owner, shop)).toBeNull()
    expect(
      await withdrawCapabilityCheck(app, editor, shop, "binding", "The brochure is out of date"),
    ).toBe("done")
    const [row] = await db.asAdmin<{
      evidence_level: string
      confirmed_at: string
      source_id: string
    }>(
      "select evidence_level, confirmed_at::text, source_id from public.shop_capabilities where shop_id = $1 and term_id = 'binding'",
      [shop],
    )
    expect(row).toEqual({
      evidence_level: "imported",
      confirmed_at: "2026-07-15",
      source_id: SOURCE,
    })
    expect(await withdrawCapabilityCheck(app, editor, shop, "binding", "Again")).toBe("conflict")
  })

  it("ends when the owner's approved change replaces what was checked", async () => {
    expect(
      await checkCapability(app, editor, shop, "foil", "in_house", "https://example.com/foil", ""),
    ).toBe("done")
    expect(await proposeCapabilities(app, owner, shop, { foil: "outsourced" })).toBe("sent")
    const [proposal] = (await staffCapabilityProposals(app, editor))!.filter(
      (p) => p.shopId === shop,
    )
    expect(
      (await decideCapabilityProposal(app, editor, proposal!.id, "approved", REASON)).outcome,
    ).toBe("done")
    expect((await publicRows()).find((r) => r.term_id === "foil")).toMatchObject({
      provision: "outsourced",
      evidence_level: "owner_declared",
    })
    const [check] = await db.asAdmin<{ withdrawn_reason: string }>(
      "select withdrawn_reason from public.capability_checks where shop_id = $1 and term_id = 'foil'",
      [shop],
    )
    expect(check!.withdrawn_reason).toBe("Superseded by an owner update")
  })

  it("checks only the provision the editor saw; check and withdrawal are revisions", async () => {
    await db.asAdmin(
      `insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, confirmed_at)
       values ($1, 'die_cutting', 'outsourced', 'owner_declared', '2026-09-20')`,
      [shop],
    )
    expect(
      await checkCapability(
        app,
        editor,
        shop,
        "die_cutting",
        "in_house",
        "https://example.com/d",
        "",
      ),
    ).toBe("conflict") // another editor's approval changed it meanwhile
    expect(
      await checkCapability(
        app,
        editor,
        shop,
        "die_cutting",
        "outsourced",
        "https://example.com/d",
        "",
      ),
    ).toBe("done")
    expect(await withdrawCapabilityCheck(app, editor, shop, "die_cutting", "Wrong page")).toBe(
      "done",
    )
    const revisions = await db.asAdmin<{ before: string; after: string }>(
      `select before, after from public.shop_revisions where shop_id = $1 and field = 'capability'
       and before like 'die_cutting%' order by id`,
      [shop],
    )
    expect(revisions).toEqual([
      {
        before: "die_cutting: outsourced (owner_declared, 2026-09-20)",
        after: `die_cutting: outsourced (editor_verified, ${today})`,
      },
      {
        before: `die_cutting: outsourced (editor_verified, ${today})`,
        after: "die_cutting: outsourced (owner_declared, 2026-09-20)",
      },
    ])
  })

  it("a check without a record (written outside check_capability) cannot be withdrawn exactly: unrecorded", async () => {
    await db.asAdmin(
      `update public.shop_capabilities set evidence_level = 'editor_verified'
       where shop_id = $1 and term_id = 'die_cutting'`,
      [shop],
    )
    expect(await withdrawCapabilityCheck(app, editor, shop, "die_cutting", "Out of date")).toBe(
      "unrecorded",
    )
  })
})

describe("an update whose author has gone, or has been replaced", () => {
  it("is rejected, with the reason, when its author's ownership ends", async () => {
    expect(await proposeCapabilities(app, owner, shop, { foil: "unknown" })).toBe("sent")
    const [proposal] = (await staffCapabilityProposals(app, editor))!.filter(
      (p) => p.shopId === shop,
    )
    await db.asAdmin("delete from public.shop_memberships where shop_id = $1 and user_id = $2", [
      shop,
      OWNER1,
    ])
    const [row] = await db.asAdmin<{ status: string; decision_reason: string }>(
      "select status, decision_reason from public.capability_proposals where id = $1",
      [proposal!.id],
    )
    expect(row).toEqual({
      status: "rejected",
      decision_reason: "The owner no longer manages the listing",
    })
    expect((await staffCapabilityProposals(app, editor))!.some((p) => p.shopId === shop)).toBe(
      false,
    )
    expect(
      (await decideCapabilityProposal(app, editor, proposal!.id, "approved", REASON)).outcome,
    ).toBe("conflict")
    await db.asAdmin(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
      [shop, OWNER1],
    )
    expect(await ownerCapabilityProposal(app, owner, shop)).toBeUndefined() // it does not come back
  })

  it("a replaced update is a new one: the editor's older page gets a conflict", async () => {
    expect(await proposeCapabilities(app, owner, shop, { foil: "unknown" })).toBe("sent")
    const [older] = (await staffCapabilityProposals(app, editor))!.filter((p) => p.shopId === shop)
    expect(await proposeCapabilities(app, owner, shop, { foil: "in_house", binding: null })).toBe(
      "sent",
    )
    expect(
      (await decideCapabilityProposal(app, editor, older!.id, "approved", REASON)).outcome,
    ).toBe("conflict")
    const [newer] = (await staffCapabilityProposals(app, editor))!.filter((p) => p.shopId === shop)
    expect(newer!.id).not.toBe(older!.id)
    expect(newer!.changes).toEqual({ foil: "in_house", binding: null })
  })

  it("a check follows its capability when a merge moves it, and can still be withdrawn there", async () => {
    const [dup] = await db.asAdmin<{ id: string; slug: string }>(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status)
       values ($1, 'Capability Merge Dup', $2, 'city', 'published') returning id, slug`,
      [`${run}-dup`, GHENT],
    )
    await db.asAdmin(
      `insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, confirmed_at)
       values ($1, 'offset_web', 'in_house', 'owner_declared', '2026-09-01')`,
      [dup!.id],
    )
    expect(
      await checkCapability(
        app,
        editor,
        dup!.id,
        "offset_web",
        "in_house",
        "https://example.com/w",
        "",
      ),
    ).toBe("done")
    const [kept] = await db.asAdmin<{ slug: string }>(
      "select slug from public.shops where id = $1",
      [shop],
    )
    await db.asAdmin("delete from public.capability_proposals where shop_id = $1", [shop])
    expect(
      (await mergeListing(app, editor, dup!.id, "published", kept!.slug, REASON)).outcome,
    ).toBe("done")
    expect(await withdrawCapabilityCheck(app, editor, shop, "offset_web", "Wrong shop")).toBe(
      "done",
    )
    await db.asAdmin("delete from public.shops where id = $1", [dup!.id])
  })
})
