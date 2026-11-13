import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { decideClaim, ownClaim, requestClaim, staffClaims, type Account } from "../../lib/claims"
import { testDb } from "../support/db"
import {
  removeStaffAccounts,
  runPrefix,
  staffAccount,
  staffSession,
  verifiedAccount,
} from "../support/staff-session"

// Ticket 39 (FR-025, FR-029, FR-024; TEST-SEAMS S3, S4): editors decide claims through lib/claims and the functions of
// migration 0014. An approval makes the claimant the listing's one owner and the public label says so; a second
// approval on the same listing needs an explicit override, after which exactly one membership remains and the
// replaced owner's claim reads as ended; a rejection records the reason the claimant sees, never the internal note; a
// pending or rejected claim, even with a shop-domain address, grants nothing; nobody decides their own claim; only
// staff with a live, stepped-up session decide, once. Shops D4, D6 and D19, which no other suite claims and which are
// put back unclaimed. Addresses carry this run's stamp, and audit rows are read from this run's first id on, so the
// file passes again without a reset.
const db = testDb()
const PREFIX = runPrefix("t39")
const app = db.pools.app
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const SHOPS = [D(4), D(6), D(19)]
let EDITOR = "" // this file's own editor (staffAccount, beforeAll)
const run = `${Date.now()}`
const at = (name: string) => `${name}-${run}@claim-decisions.example.test`
const REASON = "The register extract names the claimant as manager"
const NOTE = "Internal: phoned the shop's public number to check"
const people: string[] = []
let editor: Account
let firstEvent = 0

async function claimant(email: string, shop: string, domainEmail = false) {
  const account = await verifiedAccount(db, PREFIX, email)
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
/** A pending claim filed while the listing was still unclaimed, as a competing claim is. */
async function competing(email: string, shop: string) {
  const account = await verifiedAccount(db, PREFIX, email)
  people.push(account.userId)
  const [row] = await db.asAdmin<{ id: string }>(
    "insert into public.claims (shop_id, user_id, role) values ($1, $2, 'owner') returning id",
    [shop, account.userId],
  )
  return { account, claim: row!.id }
}
const owners = (shop: string) =>
  db
    .asAdmin<{
      user_id: string
    }>("select user_id from public.shop_memberships where shop_id = $1", [shop])
    .then((rows) => rows.map((r) => r.user_id))
const label = (shop: string) =>
  db.asPublic<{ claim_status: string; claimed_at: string | null }>(
    "select claim_status, claimed_at from public.public_shops where id = $1",
    [shop],
  )
const events = (sql: string, values: unknown[]) =>
  db.asAdmin<{ action: string; actor: string; db_role: string; details: Record<string, unknown> }>(
    `select action, actor, db_role, details from public.audit_events where id > $1 and (${sql}) order by id`,
    [firstEvent, ...values],
  )

beforeAll(async () => {
  editor = await staffAccount(db, PREFIX)
  EDITOR = editor.userId
  const [{ max }] = (await db.asAdmin<{ max: number }>(
    "select coalesce(max(id), 0)::int as max from public.audit_events",
  )) as [{ max: number }]
  firstEvent = max
})
afterAll(async () => {
  await db.asAdmin("delete from public.shop_memberships where shop_id = any($1::uuid[])", [SHOPS])
  await db.asAdmin(
    "update public.shops set claim_status = 'unclaimed', claimed_at = null where id = any($1::uuid[])",
    [SHOPS],
  )
  await db.asAdmin('delete from auth."user" where id = any($1::uuid[])', [people])
  await db.asAdmin("delete from auth.session where token like $1", [PREFIX + "-%"])
  await removeStaffAccounts(db)
  await db.end()
})

describe("claim decisions (S3)", () => {
  let first: Awaited<ReturnType<typeof claimant>>

  it("a pending claim, even from the shop's own domain, grants nothing until an editor decides", async () => {
    first = await claimant(`owner-${run}@demo-packaging-06.example`, D(6), true) // at D6's website host
    expect((await staffClaims(app, editor))!.find((c) => c.id === first.claim)).toMatchObject({
      status: "pending",
      domainEmail: true,
    })
    expect(await owners(D(6))).toEqual([])
    expect(await label(D(6))).toEqual([{ claim_status: "unclaimed", claimed_at: null }])
  })

  it("approval makes the claimant the one owner, says so publicly, and is audited", async () => {
    const result = await decideClaim(app, editor, first.claim, "approved", REASON, NOTE, "")
    expect(result).toMatchObject({ outcome: "done", notify: first.email, ended: [], shop: D(6) })
    expect(await owners(D(6))).toEqual([first.account.userId])
    const [public_] = await label(D(6))
    expect(public_!.claim_status).toBe("approved") // the profile's "Owner claimed · since {date}"
    expect(public_!.claimed_at).not.toBeNull()
    const audit = await events(
      "(action = 'claim.approved' and details->>'claim' = $2) or (action = 'membership.granted' and details->>'shop_id' = $3)",
      [first.claim, D(6)],
    )
    expect(audit.map((e) => [e.action, e.actor, e.db_role])).toEqual([
      ["membership.granted", EDITOR, "claim_reviewer"],
      ["claim.approved", EDITOR, "claim_reviewer"],
    ])
    expect(JSON.stringify(audit)).not.toContain(NOTE)
    expect((await ownClaim(app, first.account, first.claim))!).toMatchObject({
      status: "approved",
      endedAt: null,
    })
  })

  it("a competing claim cannot also be approved without an explicit override; then exactly one owner remains", async () => {
    const rival = await competing(at("rival"), D(6))
    expect((await decideClaim(app, editor, rival.claim, "approved", REASON, "", "")).outcome).toBe(
      "needs_override",
    )
    expect((await ownClaim(app, rival.account, rival.claim))!.status).toBe("pending")
    const result = await decideClaim(
      app,
      editor,
      rival.claim,
      "approved",
      REASON,
      "",
      "The owner sold the shop",
    )
    expect(result).toMatchObject({ outcome: "done", ended: [first.email] })
    expect(await owners(D(6))).toEqual([rival.account.userId])
    // The replaced owner's page no longer says they manage it; the override's reason stays with staff.
    const replaced = (await ownClaim(app, first.account, first.claim))!
    expect(replaced.endedAt).not.toBeNull()
    expect(JSON.stringify(replaced)).not.toContain("sold the shop")
    const audit = await events(
      "(action = 'membership.revoked' and subject_user = $2) or (action = 'claim.approved' and details->>'claim' = $3)",
      [first.account.userId, rival.claim],
    )
    expect(audit.map((e) => e.action)).toEqual(["membership.revoked", "claim.approved"])
    expect(audit[1]!.details).toMatchObject({ override: "The owner sold the shop" })
  })

  it("two approvals of different claims on one listing at once: one owner, the other needs an override", async () => {
    const [a, b] = [await claimant(at("race-a"), D(19)), await claimant(at("race-b"), D(19))]
    const results = await Promise.all([
      decideClaim(app, editor, a.claim, "approved", REASON, "", ""),
      decideClaim(app, editor, b.claim, "approved", REASON, "", ""),
    ])
    expect(results.map((r) => r.outcome).sort()).toEqual(["done", "needs_override"])
    expect(await owners(D(19))).toHaveLength(1)
  })

  it("a rejection records the reason the claimant sees, never the note, and grants nothing", async () => {
    const { account, claim, email } = await claimant(at("rejected"), D(4))
    expect(
      (await decideClaim(app, editor, claim, "rejected", REASON, NOTE, "Not allowed")).outcome,
    ).toBe("invalid") // an override belongs to an approval
    expect((await decideClaim(app, editor, claim, "rejected", "no", NOTE, "")).outcome).toBe(
      "invalid",
    )
    const result = await decideClaim(app, editor, claim, "rejected", REASON, NOTE, "")
    expect(result).toMatchObject({ outcome: "done", notify: email, ended: [] })
    const own = (await ownClaim(app, account, claim))!
    expect(own).toMatchObject({ status: "rejected", reason: REASON })
    expect(JSON.stringify(own)).not.toContain(NOTE)
    expect(await owners(D(4))).toEqual([])
    expect(await label(D(4))).toEqual([{ claim_status: "unclaimed", claimed_at: null }])
    const [event] = await events("action = 'claim.rejected' and details->>'claim' = $2", [claim])
    expect(event).toMatchObject({ actor: EDITOR, details: { reason: REASON, noted: true } })
    expect(JSON.stringify(event)).not.toContain(NOTE)
    // Decided once.
    expect((await decideClaim(app, editor, claim, "approved", REASON, "", "")).outcome).toBe(
      "conflict",
    )
  })

  it("nobody decides their own claim; only staff with a live, stepped-up session decide", async () => {
    const own = await competing(at("own"), D(4))
    // The editor's own account files a claim; the editor may not decide it.
    const [mine] = await db.asAdmin<{ id: string }>(
      "insert into public.claims (shop_id, user_id, role) values ($1, $2, 'owner') returning id",
      [D(19), EDITOR],
    )
    expect(
      (await decideClaim(app, editor, mine!.id, "approved", REASON, "", "x y z")).outcome,
    ).toBe("refused")
    await db.asAdmin("delete from public.claims where id = $1", [mine!.id])
    const stranger = await staffAccount(db, PREFIX, null)
    const notStepped = await staffSession(db, PREFIX, EDITOR, { stepUp: false })
    for (const actor of [stranger, notStepped]) {
      expect((await decideClaim(app, actor, own.claim, "approved", REASON, "", "")).outcome).toBe(
        "refused",
      )
      expect(await staffClaims(app, actor)).toBeNull()
    }
    await expect(
      db.asApp(
        "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'x')",
        [D(4), own.account.userId],
      ),
    ).rejects.toThrow(/permission denied/)
    await expect(
      db.asApp("update public.claims set status = 'approved' where id = $1", [own.claim]),
    ).rejects.toThrow(/permission denied/)
    expect(await owners(D(4))).toEqual([])
  })

  it("two editors deciding one claim at once: one decision", async () => {
    const { claim } = await claimant(at("race"), D(4))
    const results = await Promise.all([
      decideClaim(app, editor, claim, "rejected", REASON, "", ""),
      decideClaim(app, editor, claim, "rejected", REASON, "", ""),
    ])
    expect(results.map((r) => r.outcome).sort()).toEqual(["conflict", "done"])
  })
})
