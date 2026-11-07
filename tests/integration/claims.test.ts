import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ownClaim, requestClaim, type Account, type ClaimRequest } from "../../lib/claims"
import { isPublishedSlug } from "../../lib/shops/listing-status"
import { testDb } from "../support/db"
import { staffSession } from "../support/staff-session"

// Ticket 33 (FR-025, FR-014; TEST-SEAMS S3, S4; scenario 6 part): an account asks to manage an unclaimed listing
// through lib/claims and the functions of migration 0013. A claim stays pending, grants no membership and changes
// nothing public; an address at the shop's website domain is a signal the database checks, never an approval; a
// competing claim shows each claimant the notice, never who; only the account's live session files or reads a claim.
const db = testDb()
const app = db.pools.app
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const DOMAIN = "claims-test.example.test"
const people: string[] = []

/** A verified account, as Better Auth makes one, with a live session. */
async function person(email: string): Promise<Account> {
  const [user] = await db.asAdmin<{ id: string }>(
    `insert into auth."user" (email, "emailVerified") values ($1, true) returning id`,
    [email],
  )
  people.push(user!.id)
  return staffSession(db, "t33", user!.id, { stepUp: false })
}
const ask = (account: Account, shop: string, extra: Partial<ClaimRequest> = {}) =>
  requestClaim(app, account, {
    shop,
    role: "owner",
    domainEmail: false,
    callback: false,
    other: false,
    notes: "I run the shop with my partner.",
    news: false,
    ...extra,
  })
const claimRow = async (id: string) =>
  (
    await db.asAdmin<Record<string, unknown>>(
      "select status, domain_email, callback, other_evidence, notes, news_consented_at from public.claims where id = $1",
      [id],
    )
  )[0]!
const publicView = (shop: string) =>
  db.asPublic("select * from public.public_shops where id = $1", [shop])

let owner: Account
let rival: Account
beforeAll(async () => {
  owner = await person(`owner@demo-quick-print-10.example`) // at D10's website host
  rival = await person(`rival@${DOMAIN}`)
})
afterAll(async () => {
  await db.asAdmin('delete from auth."user" where id = any($1::uuid[])', [people]) // claims and sessions go with them
  await db.end()
})

describe("claims (S3)", () => {
  it("a claim stays pending, grants no membership and changes nothing public", async () => {
    const before = await publicView(D(10))
    const { outcome, claim } = await ask(owner, D(10), { domainEmail: true, news: true })
    expect(outcome).toBe("done")
    expect(await claimRow(claim!)).toMatchObject({
      status: "pending",
      notes: "I run the shop with my partner.",
    })
    expect((await claimRow(claim!)).news_consented_at).not.toBeNull()
    expect(
      await db.asAdmin("select 1 from public.shop_memberships where user_id = $1", [owner.userId]),
    ).toEqual([])
    expect(await publicView(D(10))).toEqual(before)
    const [event] = await db.asAdmin<{ actor: string; details: Record<string, unknown> }>(
      "select actor, details from public.audit_events where action = 'claim.requested' and details->>'claim' = $1",
      [claim],
    )
    expect(event).toMatchObject({
      actor: owner.userId,
      details: { shop: D(10), domain_email: true },
    })
    expect(JSON.stringify(event)).not.toContain("partner") // the notes stay with the claim
    // Asking again returns the same pending claim.
    expect(await ask(owner, D(10))).toEqual({ outcome: "exists", claim })
  })

  it("an address at the shop's website domain is a signal the database checks, and approves nothing", async () => {
    const own = (await ownClaim(app, owner, (await ask(owner, D(10))).claim!))!
    expect(own).toMatchObject({ status: "pending", domainEmail: true })
    // Ticking the box from another address records nothing; nor does a callback to a number that isn't on record.
    const { claim } = await ask(rival, D(7), { domainEmail: true, callback: true, other: true })
    expect(await claimRow(claim!)).toMatchObject({
      domain_email: false,
      callback: false,
      other_evidence: true,
    })
    expect(
      (
        await db.asAdmin<{ c: string }>(
          "select claim_status as c from public.shops where id = $1",
          [D(10)],
        )
      )[0]!.c,
    ).toBe("unclaimed")
  })

  it("competing claims: each claimant sees the notice, never who, and never the other's claim", async () => {
    const mine = (await ask(owner, D(10))).claim!
    const theirs = (await ask(rival, D(10))).claim!
    expect((await ownClaim(app, owner, mine))!.competing).toBe(true)
    expect((await ownClaim(app, rival, theirs))!.competing).toBe(true)
    expect(await ownClaim(app, rival, mine)).toBeNull()
    expect(JSON.stringify(await ownClaim(app, rival, theirs))).not.toContain(owner.userId)
  })

  it("is for published, unclaimed listings only, and 5 pending claims per account", async () => {
    const lone = await person(`lone@${DOMAIN}`)
    for (const shop of [D(1), D(17), "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f"])
      // claimed, draft, unknown
      expect((await ask(lone, shop)).outcome, shop).toBe("unavailable")
    for (const n of [3, 4, 6, 7, 10]) expect((await ask(lone, D(n))).outcome).toBe("done")
    expect((await ask(lone, D(11))).outcome).toBe("limited")
  })

  it("a claim page exists while the listing is published and unclaimed (the Proxy's check)", async () => {
    expect(await isPublishedSlug("demo-quick-print-10", true)).toBe(true)
    expect(await isPublishedSlug("demo-print-house-01", true)).toBe(false) // claimed
    expect(await isPublishedSlug("demo-print-house-01")).toBe(true) // its profile stays
    expect(await isPublishedSlug("demo-draft-17", true)).toBe(false)
  })

  it("needs the account's live session; the app role files and reads no claim", async () => {
    const expired = await staffSession(db, "t33", rival.userId, {
      stepUp: false,
      expiresIn: "-1 minute",
    })
    expect((await ask(expired, D(12))).outcome).toBe("refused")
    expect((await ask({ ...owner, sessionToken: rival.sessionToken }, D(12))).outcome).toBe(
      "refused",
    )
    expect((await ask(owner, D(12), { notes: "x".repeat(601) })).outcome).toBe("invalid")
    await expect(
      db.asApp("insert into public.claims (shop_id, user_id, role) values ($1, $2, 'owner')", [
        D(12),
        owner.userId,
      ]),
    ).rejects.toThrow(/permission denied/)
    await expect(db.asApp("select notes from public.claims")).rejects.toThrow(/permission denied/)
  })
})
