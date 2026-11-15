import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { exportPersonalData } from "../../lib/privacy-export"
import { testDb } from "../support/db"
import { removeStaffAccounts, staffAccount, staffSession } from "../support/staff-session"

// Ticket 59 (FR-052.6; TEST-SEAMS S9): an admin exports everything linked to one address, through lib/privacy-export and
// migration 0025. U-OWNER1 manages D01 (seed); this file gives them a claim with notes, a removal request sent from
// their address and a nomination update address, and gives U-OWNER2 the same, so the export can be checked for what it
// holds and for what it must not: the other owner's data, staff notes, secrets. Rows made here are removed afterwards;
// the caller is an admin of this file's own, and the seeded admin's factor is only read.
const db = testDb()
const app = db.pools.app
const run = `t59-${Date.now()}`
const [ADMIN, EDITOR, OWNER1, OWNER2] = [1, 2, 3, 4].map(
  (n) => `c0000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
)
const OWNER1_EMAIL = "u-owner1@fixtures.example.test"
const OWNER2_EMAIL = "u-owner2@fixtures.example.test"
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
let admin: Awaited<ReturnType<typeof staffSession>>
let editor: Awaited<ReturnType<typeof staffSession>>
let started = ""

beforeAll(async () => {
  // The caller: an admin of this file's own. The seeded admin is exported below, so it has a session (no step-up).
  admin = await staffAccount(db, run, "admin")
  editor = await staffAccount(db, run)
  await staffSession(db, run, ADMIN, { stepUp: false })
  started = (await db.asAdmin<{ now: string }>("select now()::text as now"))[0]!.now
  for (const [user, email, shop, note] of [
    [OWNER1, OWNER1_EMAIL, D(3), `${run} I run the shop with my partner`],
    [OWNER2, OWNER2_EMAIL, D(9), `${run} other person's evidence`],
  ] as const) {
    await db.asAdmin(
      `insert into public.claims (shop_id, user_id, status, role, other_evidence, notes, decided_at, decided_by,
                                  decision_reason, internal_note)
       values ($1, $2, 'rejected', 'owner', true, $3, now(), $4, 'No evidence yet', $5)`,
      [shop, user, note, EDITOR, `${run} staff note about ${email}`],
    )
    await db.asAdmin(
      `insert into public.reports (shop_id, kind, details, requester_email, due_on)
       values ('d0000000-0000-4000-8000-000000000002', 'removal_privacy', $1, $2, current_date + 30)`,
      [`${run} please remove my phone number`, email],
    )
    await db.asAdmin(
      `with s as (insert into public.submissions (shop_name, name_key, place_id, website)
                  values ($1, $1, 'a0000000-0000-4000-8000-000000000001', 'https://example.com') returning id)
       insert into public.consents (submission_id, purpose, email)
       select id, 'nomination_updates', $2 from s`,
      [`${run} suggested by ${email}`, email],
    )
  }
})
afterAll(async () => {
  await db.asAdmin("delete from public.claims where notes like $1", [`${run}%`])
  await db.asAdmin("delete from public.reports where details like $1", [`${run}%`])
  await db.asAdmin("delete from public.submissions where shop_name like $1", [`${run}%`])
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

describe("a personal-data export (FR-052.6)", () => {
  it("holds everything linked to the address", async () => {
    const found = await exportPersonalData(app, admin, " U-Owner1@Fixtures.example.test ")
    if (typeof found === "string") throw new Error(found)
    expect(found).toMatchObject({
      email_address: OWNER1_EMAIL,
      account: { email: OWNER1_EMAIL, email_verified: true },
      listings_managed: [expect.objectContaining({ listing: "Demo Print House 01" })],
      claims: expect.arrayContaining([
        expect.objectContaining({
          notes: `${run} I run the shop with my partner`,
          status: "rejected",
        }),
      ]),
      removal_and_privacy_requests: expect.arrayContaining([
        expect.objectContaining({
          details: `${run} please remove my phone number`,
          status: "pending",
        }),
      ]),
      nomination_update_addresses: expect.arrayContaining([
        expect.objectContaining({
          suggested_shop: `${run} suggested by ${OWNER1_EMAIL}`,
          website: "https://example.com",
        }),
      ]),
    })
    expect(Array.isArray(found.audit_trail)).toBe(true)
  })

  it("holds nothing about anyone else, no staff notes and no secret", async () => {
    // A co-owner on D01 for this test: their account must not appear in U-OWNER1's export.
    await db.asAdmin(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
      [D(1), OWNER2],
    )
    try {
      const text = JSON.stringify(await exportPersonalData(app, admin, OWNER1_EMAIL))
      for (const absent of [
        OWNER2_EMAIL,
        OWNER2,
        "other person's evidence",
        "staff note",
        EDITOR, // the deciding editor
        "token",
        "password",
        "secret",
      ])
        expect(text, absent).not.toContain(absent)
    } finally {
      await db.asAdmin("delete from public.shop_memberships where shop_id = $1 and user_id = $2", [
        D(1),
        OWNER2,
      ])
    }
    // The seeded admin's export (asked by this file's admin): their sessions are listed, their tokens and their
    // factor's secret are not.
    const own = await exportPersonalData(app, admin, "u-admin@fixtures.example.test")
    if (typeof own === "string") throw new Error(own)
    const ownText = JSON.stringify(own)
    expect((own.sessions as unknown[]).length).toBeGreaterThan(0)
    const secrets = await db.asAdmin<{ value: string }>(
      `select token as value from auth.session where "userId" = $1
       union all select secret_ciphertext from public.staff_factors where user_id = $1`,
      [ADMIN],
    )
    expect(secrets.length).toBeGreaterThan(1)
    for (const { value } of secrets) expect(ownText).not.toContain(value)
    expect(Object.keys(own).sort()).toEqual(
      [
        "account",
        "activity",
        "audit_trail",
        "capability_updates",
        "claim_documents_sent",
        "claims",
        "email_address",
        "erased_on_request",
        "exported_at",
        "images_sent",
        "listings_managed",
        "listings_showing_this_address",
        "nomination_update_addresses",
        "owner_requests",
        "pending_sign_in_links",
        "removal_and_privacy_requests",
        "roles",
        "second_factor",
        "second_factor_checks",
        "sessions",
        "setup_codes",
        "sign_in_methods",
      ].sort(),
    )
  })

  it("answers for an address with no account, from what was sent from it", async () => {
    const found = await exportPersonalData(app, admin, "nobody@nowhere.example.test")
    expect(found).toMatchObject({
      account: null,
      claims: [],
      sessions: [],
      email_address: "nobody@nowhere.example.test",
    })
  })

  it("is for admins only, takes an email address only, and audits each export without the address", async () => {
    expect(await exportPersonalData(app, editor, OWNER1_EMAIL)).toBe("refused")
    expect(await exportPersonalData(app, { ...admin, sessionToken: "forged" }, OWNER1_EMAIL)).toBe(
      "refused",
    )
    for (const address of [
      "",
      "owner1",
      "@example.com",
      "a b@example.com",
      `${"a".repeat(250)}@x.example`,
    ])
      expect(await exportPersonalData(app, admin, address), address).toBe("invalid")
    const events = await db.asAdmin<{
      actor: string
      subject_user: string | null
      details: unknown
    }>(
      "select actor, subject_user, details from public.audit_events where action = 'privacy.exported' and at >= $1 order by id",
      [started],
    )
    expect(events).toContainEqual({
      actor: admin.userId,
      subject_user: OWNER1,
      details: { account_found: true },
    })
    expect(events).toContainEqual({
      actor: admin.userId,
      subject_user: null,
      details: { account_found: false },
    })
    expect(JSON.stringify(events)).not.toContain("@")
    await expect(
      db.asPublic("select public.personal_data_export(null, null, 'a@b.example')"),
    ).rejects.toMatchObject({
      code: "42501",
    })
  })
})
