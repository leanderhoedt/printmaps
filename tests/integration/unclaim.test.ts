import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { changeOwnership, staffOwners } from "../../lib/claims"
import { proposeEdit, requestRemoval, unclaimShop } from "../../lib/owners"
import { testDb } from "../support/db"
import {
  removeStaffAccounts,
  staffAccount,
  staffSession,
  verifiedAccount,
} from "../support/staff-session"

// Ticket 49 (FR-028, FR-025, FR-051; TEST-SEAMS S3 "unclaim → the membership ends; the audit keeps the actor"): an
// owner steps back, and an editor ends an ownership with a reason, through migration 0019. With no owner left the
// profile's "Owner claimed" goes; with another owner it stays. D12, which no other suite claims: two accounts made
// here own it through approved claims, and it is put back unclaimed afterwards.
const db = testDb()
const app = db.pools.app
const SHOP = "d0000000-0000-4000-8000-000000000012"
let EDITOR = "" // this file's own editor (staffAccount, beforeAll)
const run = `t49-${Date.now()}`
const REASON = "The registry shows a new manager"
type Session = Awaited<ReturnType<typeof staffSession>>
let first: Session, second: Session, editor: Session
let firstEvent = 0

const label = () =>
  db
    .asPublic<{ claim_status: string; claimed_at: string | null }>(
      "select claim_status, claimed_at::text from public.public_shops where id = $1",
      [SHOP],
    )
    .then((rows) => rows[0]!)
/** Makes the account an owner of D12 as an approved claim does. */
async function own(account: Session) {
  await db.asAdmin(
    `insert into public.claims (shop_id, user_id, role, status, decided_at, decided_by, decision_reason)
     values ($1, $2, 'owner', 'approved', now(), $3, 'Test ownership')`,
    [SHOP, account.userId, EDITOR],
  )
  await db.asAdmin(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
    [SHOP, account.userId],
  )
  await db.asAdmin(
    "update public.shops set claim_status = 'approved', claimed_at = current_date where id = $1",
    [SHOP],
  )
}
const events = (action: string) =>
  db.asAdmin<{ actor: string; subject_user: string; details: Record<string, unknown> }>(
    "select actor, subject_user, details from public.audit_events where id > $1 and action = $2 order by id",
    [firstEvent, action],
  )

beforeAll(async () => {
  first = await verifiedAccount(db, run, `first-${run}@unclaim.example.test`)
  second = await verifiedAccount(db, run, `second-${run}@unclaim.example.test`)
  editor = await staffAccount(db, run)
  EDITOR = editor.userId
  firstEvent = (
    await db.asAdmin<{ max: number }>(
      "select coalesce(max(id), 0)::int as max from public.audit_events",
    )
  )[0]!.max
})
afterAll(async () => {
  await db.asAdmin("delete from public.reports where shop_id = $1", [SHOP])
  await db.asAdmin("delete from public.shop_memberships where shop_id = $1", [SHOP])
  await db.asAdmin(
    "update public.shops set claim_status = 'unclaimed', claimed_at = null where id = $1",
    [SHOP],
  )
  await db.asAdmin('delete from auth."user" where id = any($1::uuid[])', [
    [first.userId, second.userId],
  ]) // their claims and sessions go too
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

describe("an owner stepping back", () => {
  it("keeps the label while another owner remains, and takes it off when the last one goes", async () => {
    await own(first)
    await own(second)
    await db.asAdmin("update public.shops set owner_confirmed_at = current_date where id = $1", [
      SHOP,
    ])
    const confirmed = () =>
      db
        .asAdmin<{ d: string | null }>(
          "select owner_confirmed_at::text as d from public.shops where id = $1",
          [SHOP],
        )
        .then((rows) => rows[0]!.d)
    expect(await unclaimShop(app, second, SHOP)).toBe(false) // the first still manages it
    expect((await label()).claim_status).toBe("approved")
    expect(await confirmed()).not.toBeNull() // an owner remains: their confirmation stays (ticket 94)
    expect(await unclaimShop(app, first, SHOP)).toBe(true)
    expect(await label()).toEqual({ claim_status: "unclaimed", claimed_at: null })
    expect(await confirmed()).toBeNull() // no owner left: nobody's confirmation shows
    const ended = await db.asAdmin<{ user_id: string; ended: boolean }>(
      "select user_id, ended_at is not null as ended from public.claims where shop_id = $1 order by user_id",
      [SHOP],
    )
    expect(ended.every((c) => c.ended)).toBe(true)
    // The audit keeps who did it (the membership trigger and the step itself).
    const revoked = await events("membership.revoked")
    expect(revoked.map((e) => [e.actor, e.subject_user])).toEqual([
      [second.userId, second.userId],
      [first.userId, first.userId],
    ])
    expect((await events("claim.unclaimed")).map((e) => e.actor)).toEqual([
      second.userId,
      first.userId,
    ])
  })

  it("refuses an account that does not own the listing, and a dead session", async () => {
    await own(first)
    expect(await unclaimShop(app, second, SHOP)).toBeNull()
    expect(await unclaimShop(app, { ...first, sessionToken: "forged" }, SHOP)).toBeNull()
    expect((await label()).claim_status).toBe("approved")
  })
})

describe("an editor ending an ownership in a dispute", () => {
  it("lists the owners for staff only", async () => {
    expect((await staffOwners(app, editor, SHOP))!.map((o) => o.email)).toEqual([
      `first-${run}@unclaim.example.test`,
    ])
    expect(await staffOwners(app, first, SHOP)).toBeNull()
  })

  it("ends it with a reason, returns the address for the notice, and audits it", async () => {
    for (const reason of ["", "  "])
      expect((await changeOwnership(app, editor, SHOP, first.userId, reason, null)).outcome).toBe(
        "invalid",
      )
    expect((await changeOwnership(app, first, SHOP, first.userId, REASON, null)).outcome).toBe(
      "refused",
    )
    expect(await changeOwnership(app, editor, SHOP, first.userId, REASON, null)).toEqual({
      outcome: "done",
      email: `first-${run}@unclaim.example.test`,
      successorEmail: null,
      shopName: "Demo Drukkerij 12",
      shopSlug: "demo-drukkerij-12",
    })
    expect(await label()).toEqual({ claim_status: "unclaimed", claimed_at: null })
    expect(await events("claim.ownership_ended")).toEqual([
      { actor: EDITOR, subject_user: first.userId, details: { shop: SHOP, reason: REASON } },
    ])
    expect((await events("membership.revoked")).at(-1)).toMatchObject({
      actor: EDITOR,
      subject_user: first.userId,
    })
    // Again: nobody owns it now.
    expect((await changeOwnership(app, editor, SHOP, first.userId, REASON, null)).outcome).toBe(
      "conflict",
    )
  })

  it("transfers an ownership to another account by its address, and refuses an unknown one", async () => {
    await own(first)
    expect(
      (
        await changeOwnership(
          app,
          editor,
          SHOP,
          first.userId,
          REASON,
          "nobody@unclaim.example.test",
        )
      ).outcome,
    ).toBe("no_account")
    expect(
      (
        await changeOwnership(
          app,
          editor,
          SHOP,
          first.userId,
          REASON,
          `FIRST-${run}@unclaim.example.test`,
        )
      ).outcome,
    ).toBe("invalid") // the same account
    expect(
      await changeOwnership(
        app,
        editor,
        SHOP,
        first.userId,
        REASON,
        `Second-${run}@unclaim.example.test`,
      ),
    ).toMatchObject({
      outcome: "done",
      email: `first-${run}@unclaim.example.test`,
      successorEmail: `second-${run}@unclaim.example.test`,
    })
    expect((await staffOwners(app, editor, SHOP))!.map((o) => o.email)).toEqual([
      `second-${run}@unclaim.example.test`,
    ])
    expect((await label()).claim_status).toBe("approved")
    expect(await events("claim.ownership_transferred")).toEqual([
      {
        actor: EDITOR,
        subject_user: first.userId,
        details: { shop: SHOP, reason: REASON, to: second.userId },
      },
    ])
    await changeOwnership(app, editor, SHOP, second.userId, REASON, null) // back to nobody
  })

  it("closes the former owner's waiting proposals, so none can apply after a return", async () => {
    await own(first)
    expect(await proposeEdit(app, first, SHOP, "description", "A proposal from before.")).toBe(
      "done",
    )
    expect(await unclaimShop(app, first, SHOP)).toBe(true)
    const closed = await db.asAdmin(
      "select status, decision_reason from public.reports where shop_id = $1",
      [SHOP],
    )
    expect(closed).toEqual([{ status: "rejected", decision_reason: "The ownership ended" }])
    // Stepping back again, with no ownership left, is refused and audits nothing.
    const before = (await events("claim.unclaimed")).length
    expect(await unclaimShop(app, first, SHOP)).toBeNull()
    expect(await events("claim.unclaimed")).toHaveLength(before)
    await db.asAdmin("delete from public.reports where shop_id = $1", [SHOP])
  })

  it("files an owner's removal request as theirs, for an editor to decide", async () => {
    await own(first)
    expect(await requestRemoval(app, first, SHOP, "short")).toBe("invalid")
    expect(await requestRemoval(app, second, SHOP, "We closed the shop last month.")).toBe(
      "refused",
    )
    expect(await requestRemoval(app, first, SHOP, "We closed the shop last month.")).toBe("done")
    const [request] = await db.asAdmin(
      "select kind, field, details, owner_id, status from public.reports where shop_id = $1",
      [SHOP],
    )
    expect(request).toEqual({
      kind: "removal_privacy",
      field: null,
      details: "We closed the shop last month.",
      owner_id: first.userId,
      status: "pending",
    })
    expect((await events("report.removal_requested")).at(-1)?.actor).toBe(first.userId)
    // The owner's page still reads (a request has no field, so it is no waiting field proposal).
    const { ownerShops } = await import("../../lib/owners")
    expect((await ownerShops(app, first))!.find((x) => x.id === SHOP)?.pending).toEqual({})
    await changeOwnership(app, editor, SHOP, first.userId, REASON, null)
    await db.asAdmin("delete from public.reports where shop_id = $1", [SHOP])
  })

  it("gives the app role no direct way to end a membership", async () => {
    await expect(
      app.query("delete from public.shop_memberships where shop_id = $1", [SHOP]),
    ).rejects.toMatchObject({ code: "42501" })
    await expect(
      app.query("select public.release_membership($1, $2, 'x')", [SHOP, first.userId]),
    ).rejects.toMatchObject({ code: "42501" })
  })
})
