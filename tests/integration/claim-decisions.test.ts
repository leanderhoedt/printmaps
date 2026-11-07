import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { decideClaim, ownClaim, requestClaim, staffClaims, type Account } from "../../lib/claims"
import { testDb } from "../support/db"
import { staffSession, verifiedAccount } from "../support/staff-session"

// Ticket 39 (FR-025, FR-029, FR-024; TEST-SEAMS S3, S4): editors decide claims through lib/claims and the functions of
// migration 0014. An approval makes the claimant the listing's one owner and the public label says so; a second
// approval on the same listing needs an explicit override, after which exactly one membership remains; a rejection
// records the reason the claimant sees, never the internal note; a pending or rejected claim, even with a shop-domain
// address, grants nothing; only staff with a live, stepped-up session decide, once. Shops D4 and D6, which no other
// suite claims; they are put back unclaimed afterwards.
const db = testDb()
const app = db.pools.app
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const EDITOR = "c0000000-0000-4000-8000-000000000002"
const STRANGER = "c0000000-0000-4000-8000-000000000005"
const DOMAIN = "claim-decisions.example.test"
const REASON = "The register extract names the claimant as manager"
const NOTE = "Internal: phoned the shop's public number to check"
const people: string[] = []
let editor: Account

async function claimant(email: string, shop: string, domainEmail = false) {
  const account = await verifiedAccount(db, "t39", email)
  people.push(account.userId)
  const { claim } = await requestClaim(app, account, {
    shop,
    role: "manager",
    domainEmail,
    callback: false,
    other: false,
    notes: "",
    updates: true,
    news: false,
  })
  return { account, claim: claim!, email }
}
const owners = (shop: string) =>
  db
    .asAdmin<{ user_id: string }>(
      "select user_id from public.shop_memberships where shop_id = $1",
      [shop],
    )
    .then((rows) => rows.map((r) => r.user_id))
const label = (shop: string) =>
  db.asPublic<{ claim_status: string; claimed_at: string | null }>(
    "select claim_status, claimed_at from public.public_shops where id = $1",
    [shop],
  )

beforeAll(async () => {
  editor = await staffSession(db, "t39", EDITOR)
})
afterAll(async () => {
  await db.asAdmin("delete from public.shop_memberships where shop_id = any($1::uuid[])", [
    [D(4), D(6)],
  ])
  await db.asAdmin(
    "update public.shops set claim_status = 'unclaimed', claimed_at = null where id = any($1::uuid[])",
    [[D(4), D(6)]],
  )
  await db.asAdmin('delete from auth."user" where id = any($1::uuid[])', [people])
  await db.asAdmin("delete from auth.session where token like $1", ["t39-%"])
  await db.asAdmin("delete from public.staff_factors where user_id in ($1, $2)", [EDITOR, STRANGER])
  await db.end()
})

describe("claim decisions (S3)", () => {
  it("a pending claim, even from the shop's own domain, grants nothing until an editor decides", async () => {
    const { claim } = await claimant("owner@demo-packaging-06.example", D(6), true)
    expect((await staffClaims(app, editor))!.find((c) => c.id === claim)).toMatchObject({
      status: "pending",
      domainEmail: true,
    })
    expect(await owners(D(6))).toEqual([])
    expect(await label(D(6))).toEqual([{ claim_status: "unclaimed", claimed_at: null }])
  })

  it("approval makes the claimant the one owner, says so publicly, and is audited", async () => {
    const first = (await staffClaims(app, editor))!.find(
      (c) => c.claimant === "owner@demo-packaging-06.example",
    )!
    const result = await decideClaim(app, editor, first.id, "approved", REASON, NOTE, "")
    expect(result).toMatchObject({
      outcome: "done",
      notify: "owner@demo-packaging-06.example",
      shop: D(6),
      shopSlug: "demo-packaging-06",
    })
    expect(await owners(D(6))).toHaveLength(1)
    const [public_] = await label(D(6))
    expect(public_!.claim_status).toBe("approved") // the profile's "Owner claimed · since {date}"
    expect(public_!.claimed_at).not.toBeNull()
    const events = await db.asAdmin<{
      action: string
      actor: string
      db_role: string
      details: object
    }>(
      `select action, actor, db_role, details from public.audit_events
       where (action = 'claim.approved' and details->>'claim' = $1)
          or (action = 'membership.granted' and details->>'shop_id' = $2) order by id`,
      [first.id, D(6)],
    )
    expect(events.map((e) => [e.action, e.actor, e.db_role])).toEqual([
      ["membership.granted", EDITOR, "claim_reviewer"],
      ["claim.approved", EDITOR, "claim_reviewer"],
    ])
    expect(JSON.stringify(events)).not.toContain(NOTE)
  })

  it("a competing claim cannot also be approved without an explicit override; then exactly one owner remains", async () => {
    const rival = await claimant(`rival@${DOMAIN}`, D(6))
    // Filed before the approval, as a competing claim is: the listing was unclaimed when it was asked.
    expect(rival.claim).toBeNull()
    const competing = await db.asAdmin<{ id: string }>(
      `insert into public.claims (shop_id, user_id, role) values ($1, $2, 'owner') returning id`,
      [D(6), rival.account.userId],
    )
    const id = competing[0]!.id
    expect((await decideClaim(app, editor, id, "approved", REASON, "", "")).outcome).toBe(
      "needs_override",
    )
    expect((await ownClaim(app, rival.account, id))!.status).toBe("pending")
    const before = await owners(D(6))
    const result = await decideClaim(
      app,
      editor,
      id,
      "approved",
      REASON,
      "",
      "The owner sold the shop",
    )
    expect(result.outcome).toBe("done")
    const after = await owners(D(6))
    expect(after).toEqual([rival.account.userId])
    expect(after).not.toEqual(before)
    const revoked = await db.asAdmin(
      "select 1 from public.audit_events where action = 'membership.revoked' and subject_user = $1",
      [before[0]],
    )
    expect(revoked).toHaveLength(1)
  })

  it("a rejection records the reason the claimant sees, never the note, and grants nothing", async () => {
    const { account, claim, email } = await claimant(`rejected@${DOMAIN}`, D(4))
    expect(
      (await decideClaim(app, editor, claim, "rejected", REASON, NOTE, "Not allowed")).outcome,
    ).toBe(
      "invalid", // an override belongs to an approval
    )
    expect((await decideClaim(app, editor, claim, "rejected", "no", NOTE, "")).outcome).toBe(
      "invalid",
    )
    const result = await decideClaim(app, editor, claim, "rejected", REASON, NOTE, "")
    expect(result).toMatchObject({ outcome: "done", notify: email })
    const own = (await ownClaim(app, account, claim))!
    expect(own).toMatchObject({ status: "rejected", reason: REASON })
    expect(JSON.stringify(own)).not.toContain(NOTE)
    expect(await owners(D(4))).toEqual([])
    expect(await label(D(4))).toEqual([{ claim_status: "unclaimed", claimed_at: null }])
    // Decided once.
    expect((await decideClaim(app, editor, claim, "approved", REASON, "", "")).outcome).toBe(
      "conflict",
    )
  })

  it("only staff with a live, stepped-up session decide; the app role writes no membership or decision", async () => {
    const { claim } = await claimant(`waiting@${DOMAIN}`, D(4))
    const stranger = await staffSession(db, "t39", STRANGER)
    const notStepped = await staffSession(db, "t39", EDITOR, { stepUp: false })
    for (const actor of [stranger, notStepped]) {
      expect((await decideClaim(app, actor, claim, "approved", REASON, "", "")).outcome).toBe(
        "refused",
      )
      expect(await staffClaims(app, actor)).toBeNull()
    }
    await expect(
      db.asApp(
        "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'x')",
        [D(4), people.at(-1)],
      ),
    ).rejects.toThrow(/permission denied/)
    await expect(
      db.asApp("update public.claims set status = 'approved' where id = $1", [claim]),
    ).rejects.toThrow(/permission denied/)
    expect(await owners(D(4))).toEqual([])
  })

  it("two editors at once: one decision", async () => {
    const { claim } = await claimant(`race@${DOMAIN}`, D(4))
    const results = await Promise.all([
      decideClaim(app, editor, claim, "rejected", REASON, "", ""),
      decideClaim(app, editor, claim, "rejected", REASON, "", ""),
    ])
    expect(results.map((r) => r.outcome).sort()).toEqual(["conflict", "done"])
  })
})
