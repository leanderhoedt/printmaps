import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ownClaim, requestClaim, type Account, type ClaimRequest } from "../../lib/claims"
import { isClaimableSlug, listingAt } from "../../lib/shops/listing-status"
import { testDb } from "../support/db"
import { staffSession, verifiedAccount } from "../support/staff-session"

/** What the profile answers: true only for a published listing's current slug (ticket 31's resolver). */
const isPublishedSlug = async (slug: string) => (await listingAt(slug))?.outcome === "published"

// Ticket 33 (FR-025, FR-014; TEST-SEAMS S3, S4; scenario 6 part): an account asks to manage an unclaimed listing
// through lib/claims and the functions of migration 0013. Shops D12, D7, D11 and D13–D21 here; the e2e claims D10 and
// D14, so the two suites never see each other's claims. A claim stays pending, grants no membership and changes
// nothing public; an address at the shop's website domain is a signal the database checks, never an approval; a
// competing claim shows each claimant the notice, never who; only the account's live session files or reads a claim.
const db = testDb()
const app = db.pools.app
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const DOMAIN = "claims-test.example.test"
const people: string[] = []

/** A verified account with a live session, deleted after the file (its claims go with it). */
async function person(email: string): Promise<Account> {
  const account = await verifiedAccount(db, "t33", email)
  people.push(account.userId)
  return account
}
const ask = (account: Account, shop: string, extra: Partial<ClaimRequest> = {}) =>
  requestClaim(app, account, {
    shop,
    role: "owner",
    domainEmail: false,
    callback: false,
    other: false,
    notes: "I run the shop with my partner.",
    updates: true,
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
  owner = await person(`owner@demo-drukkerij-12.example`) // at D12's website host
  rival = await person(`rival@${DOMAIN}`)
})
afterAll(async () => {
  await db.asAdmin('delete from auth."user" where id = any($1::uuid[])', [people]) // claims and sessions go with them
  await db.end()
})

describe("claims (S3)", () => {
  it("a claim stays pending, grants no membership and changes nothing public", async () => {
    const before = await publicView(D(12))
    const { outcome, claim } = await ask(owner, D(12), { domainEmail: true, news: true })
    expect(outcome).toBe("done")
    expect(await claimRow(claim!)).toMatchObject({
      status: "pending",
      notes: "I run the shop with my partner.",
    })
    expect((await claimRow(claim!)).news_consented_at).not.toBeNull()
    expect(
      await db.asAdmin("select 1 from public.shop_memberships where user_id = $1", [owner.userId]),
    ).toEqual([])
    expect(await publicView(D(12))).toEqual(before)
    const [event] = await db.asAdmin<{ actor: string; details: Record<string, unknown> }>(
      "select actor, details from public.audit_events where action = 'claim.requested' and details->>'claim' = $1",
      [claim],
    )
    expect(event).toMatchObject({
      actor: owner.userId,
      details: { shop: D(12), domain_email: true },
    })
    expect(JSON.stringify(event)).not.toContain("partner") // the notes stay with the claim
    // Asking again returns the same pending claim.
    expect(await ask(owner, D(12))).toEqual({ outcome: "exists", claim })
  })

  it("an address at the shop's website domain is a signal the database checks, and approves nothing", async () => {
    const mine = (await ask(owner, D(12))).claim!
    expect(await claimRow(mine)).toMatchObject({ status: "pending", domain_email: true })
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
          [D(12)],
        )
      )[0]!.c,
    ).toBe("unclaimed")
  })

  it("records a callback only when the shop has a public number on record", async () => {
    // D11 gets a public number, with its permission and source, for this test only.
    await db.asAdmin(
      `update public.shops set public_phone = '+32 4 000 00 00', contact_permission_on = '2026-11-07',
         contact_source = 'shop_website' where id = $1`,
      [D(11)],
    )
    try {
      const { claim } = await ask(rival, D(11), { callback: true })
      expect(await claimRow(claim!)).toMatchObject({ callback: true, domain_email: false })
    } finally {
      await db.asAdmin("delete from public.claims where shop_id = $1", [D(11)])
      await db.asAdmin(
        `update public.shops set public_phone = null, contact_permission_on = null, contact_source = null
         where id = $1`,
        [D(11)],
      )
    }
  })

  it("competing claims: each claimant sees the notice, never who, and never the other's claim", async () => {
    const mine = (await ask(owner, D(12))).claim!
    const theirs = (await ask(rival, D(12))).claim!
    expect((await ownClaim(app, owner, mine))!.competing).toBe(true)
    expect((await ownClaim(app, rival, theirs))!.competing).toBe(true)
    expect(await ownClaim(app, rival, mine)).toBeNull()
  })

  it("is for published, unclaimed listings only, and 5 pending claims per account", async () => {
    const lone = await person(`lone@${DOMAIN}`)
    for (const shop of [D(1), D(17), "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f"])
      // claimed, draft, unknown
      expect((await ask(lone, shop)).outcome, shop).toBe("unavailable")
    for (const n of [13, 18, 19, 21, 3]) expect((await ask(lone, D(n))).outcome).toBe("done")
    expect((await ask(lone, D(4))).outcome).toBe("limited")
  })

  it("a claim page exists while the listing is published and unclaimed (the Proxy's check)", async () => {
    expect(await isClaimableSlug("demo-quick-print-10")).toBe(true)
    expect(await isClaimableSlug("demo-print-house-01")).toBe(false) // claimed
    expect(await isPublishedSlug("demo-print-house-01")).toBe(true) // its profile stays
    expect(await isClaimableSlug("demo-draft-17")).toBe(false)
  })

  it("needs the account's live session; the app role files and reads no claim", async () => {
    const expired = await staffSession(db, "t33", rival.userId, {
      stepUp: false,
      expiresIn: "-1 minute",
    })
    expect((await ask(expired, D(11))).outcome).toBe("refused")
    expect((await ask({ ...owner, sessionToken: rival.sessionToken }, D(11))).outcome).toBe(
      "refused",
    )
    // The decision is mailed, so the consent to it is required: the database refuses a claim without it.
    expect((await ask(owner, D(11), { updates: false })).outcome).toBe("invalid")
    expect((await ask(owner, D(11), { notes: "x".repeat(601) })).outcome).toBe("invalid")
    expect(await db.asAdmin("select 1 from public.claims where shop_id = $1", [D(11)])).toEqual([])
    await expect(
      db.asApp("insert into public.claims (shop_id, user_id, role) values ($1, $2, 'owner')", [
        D(12),
        owner.userId,
      ]),
    ).rejects.toThrow(/permission denied/)
    await expect(db.asApp("select notes from public.claims")).rejects.toThrow(/permission denied/)
  })
})
