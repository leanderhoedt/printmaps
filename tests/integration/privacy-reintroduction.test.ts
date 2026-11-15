import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  changeStatus,
  clearPrivacyMatch,
  privacyFlag,
  privacyMatches,
  renameListing,
} from "../../lib/listings"
import { decideReport } from "../../lib/reports"
import { testDb } from "../support/db"
import {
  removeStaffAccounts,
  runPrefix,
  staffAccount,
  verifiedAccount,
} from "../support/staff-session"

// D-068 safeguards (owner, 2026-11-15; migration 0042): no path brings back a business removed for privacy reasons
// without an admin's documented review, and none brings back a detail erased from it. One gate at publication, restore,
// the rename of a published listing and the approval of a name or website correction. Matches are narrow (the same
// normalized name, website host, or a point within 25 m), so a lawful business nearby is not blocked. Each listing made
// here is this file's own (a run prefix in its slug) and deleted after.
const db = testDb()
const app = db.pools.app
const run = runPrefix("d068g")
type Session = Awaited<ReturnType<typeof staffAccount>>
let editor: Session, admin: Session
let removed = ""
const made: string[] = []
const owners: string[] = []
const AT = [3.7247, 51.0538] as const // the removed shop's stored point (Ghent)

/** A listing of this file in Ghent: draft unless said otherwise, at a point when given. */
async function listing(
  name: string,
  {
    status = "draft",
    website = null,
    point = null,
    description = null,
  }: {
    status?: string
    website?: string | null
    point?: readonly [number, number] | null
    description?: string | null
  } = {},
) {
  const [row] = await db.asAdmin<{ id: string }>(
    `insert into public.shops (slug, name, place_id, location, location_precision, listing_status, website,
                               description, is_demo)
     select $1, $2, p.id,
            case when $3::float8 is null then null
                 else extensions.st_point($3, $4, 4326)::extensions.geography end,
            case when $3::float8 is null then 'city' else 'exact' end::public.location_precision,
            $5::public.listing_status, $6, $7, true
     from public.places p where p.slug = 'ghent' returning id`,
    [
      `${run}-${made.length}`,
      name,
      point?.[0] ?? null,
      point?.[1] ?? null,
      status,
      website,
      description,
    ],
  )
  made.push(row!.id)
  return row!.id
}
const gate = async (shop: string) =>
  (
    await db.asAdmin<{ gate: string | null }>(
      "select public.privacy_gate(s.id, s.name, s.website) as gate from public.shops s where s.id = $1",
      [shop],
    )
  )[0]!.gate

beforeAll(async () => {
  editor = await staffAccount(db, run)
  admin = await staffAccount(db, run, "admin")
  // The removed business: suppressed, with an approved whole-listing privacy removal and one erased detail.
  removed = await listing("Atelier Verbeke BV", {
    status: "suppressed",
    website: "https://www.atelier-verbeke.example/",
    point: AT,
  })
  await db.asAdmin("insert into public.privacy_removals (shop_id) values ($1)", [removed])
  await db.asAdmin(
    `insert into public.erased_details (shop_id, field, value_hash, words)
     select $1, 'description', public.erased_hash(w), cardinality(string_to_array(w, ' '))
     from public.erased_words('Jan Verbeke', 'BE') w`,
    [removed],
  )
})

afterAll(async () => {
  await db.asAdmin("delete from public.reports where shop_id = any($1::uuid[])", [made])
  await db.asAdmin('delete from auth."user" where id = any($1::uuid[])', [owners]) // memberships go with them
  await db.asAdmin("delete from public.shops where id = any($1::uuid[])", [made])
  await db.asAdmin("delete from public.audit_events where details ->> 'shop' = any($1::text[])", [
    made,
  ])
  await removeStaffAccounts(db)
})

describe("D-068 safeguards: what is a match", () => {
  it("name variations: case, accents, punctuation and legal forms aside", async () => {
    for (const name of [
      "atelier verbeke",
      "Atelier Verbeke bvba",
      "ATELIER  VERBEKE.",
      "Atelier Verbéke SRL",
    ])
      expect(await gate(await listing(name)), name).toBe("privacy_match")
  })

  it("the same website host, whatever the path or the www", async () => {
    const shop = await listing("Drukwerk Noord", {
      website: "http://atelier-verbeke.example/contact",
    })
    expect(await gate(shop)).toBe("privacy_match")
  })

  it("address reuse: the same building is a match an admin may clear; a street away is not", async () => {
    const next = await listing("Copyshop Zuid", { point: [AT[0] + 0.0001, AT[1]] }) // about 7 m
    expect(await gate(next)).toBe("privacy_match")
    const street = await listing("Copyshop Zuid Twee", { point: [AT[0] + 0.003, AT[1]] }) // about 210 m
    expect(await gate(street)).toBeNull()
  })

  it("not overly broad: another name, website and place in the same town is never held", async () => {
    expect(await gate(await listing("Drukkerij Gent Centrum"))).toBeNull()
    expect(
      await gate(await listing("Verbeke Kopie", { website: "https://verbeke-kopie.example" })),
    ).toBeNull()
  })
})

describe("D-068 safeguards: the gate on every way back to the public", () => {
  it("publishing a matching draft (a nomination's or an import's) waits for an admin; after the review it publishes", async () => {
    const draft = await listing("Atelier Verbeke", { point: [AT[0] + 0.00005, AT[1]] })
    expect(await changeStatus(app, editor, draft, "draft", "Checked the website")).toBe(
      "privacy_match",
    )
    // Editors learn that much only; admins see the match and why.
    expect(await privacyFlag(app, editor, draft)).toBe(true)
    expect(await privacyMatches(app, editor, draft)).toBeNull()
    expect(await privacyMatches(app, admin, draft)).toEqual([
      {
        removed,
        name: "Atelier Verbeke BV",
        slug: `${run}-0`,
        reasons: ["name", "location"],
        cleared: false,
      },
    ])
    // Only an admin clears, with a documented reason.
    expect(
      await clearPrivacyMatch(
        app,
        editor,
        draft,
        removed,
        "A different legal entity at this address.",
      ),
    ).toBe("refused")
    expect(await clearPrivacyMatch(app, admin, draft, removed, "too short")).toBe("reason")
    expect(
      await clearPrivacyMatch(
        app,
        admin,
        draft,
        removed,
        "A successor: Jan Verbeke sold the business in 2025.",
      ),
    ).toBe("names_detail") // the reason may not name an erased detail
    expect(
      await clearPrivacyMatch(
        app,
        admin,
        draft,
        removed,
        "A different legal entity (new company number) took over the premises in 2026.",
      ),
    ).toBe("done")
    expect(await privacyFlag(app, editor, draft)).toBe(false)
    expect(await changeStatus(app, editor, draft, "draft", "Checked the website")).toBe("done")
    // The removed listing itself stays removed: the clearance concerns the new listing only.
    expect(await changeStatus(app, editor, removed, "suppressed", "Trying to restore it")).toBe(
      "privacy_removed",
    )
    const [audit] = await db.asAdmin<{ n: string }>(
      "select count(*) as n from public.audit_events where action = 'privacy.cleared' and details ->> 'shop' = $1",
      [draft],
    )
    expect(Number(audit!.n)).toBe(1)
  })

  it("restoring a suppressed listing that matches waits too", async () => {
    const hidden = await listing("Atelier-Verbeke", { status: "suppressed" })
    expect(await changeStatus(app, editor, hidden, "suppressed", "Restoring")).toBe("privacy_match")
  })

  it("a published listing renamed to the removed business, or corrected to its website, waits", async () => {
    const shop = await listing("Drukkerij Oost", { status: "published" })
    const [{ slug }] = await db.asAdmin<{ slug: string }>(
      "select slug from public.shops where id = $1",
      [shop],
    )
    expect(
      (await renameListing(app, editor, shop, slug, "Atelier Verbeke", "Renamed by the owner"))
        .outcome,
    ).toBe("privacy_match")
    const [report] = await db.asAdmin<{ id: string }>(
      `insert into public.reports (shop_id, kind, field, suggested_value, details)
       values ($1, 'correction', 'website', 'https://atelier-verbeke.example', 'New website')
       returning id`,
      [shop],
    )
    const decided = await decideReport(app, editor, report!.id, "approved", "Checked it", "")
    expect(decided.outcome).toBe("privacy_match")
    const [after] = await db.asAdmin<{ name: string; website: string | null }>(
      "select name, website from public.shops where id = $1",
      [shop],
    )
    expect(after).toEqual({ name: "Drukkerij Oost", website: null }) // nothing changed
  })

  it("bypass: an editor's harmless replacement text does not hide the correction's own value from the gate", async () => {
    const shop = await listing("Drukkerij West", { status: "published" })
    const [report] = await db.asAdmin<{ id: string }>(
      `insert into public.reports (shop_id, kind, field, suggested_value, details)
       values ($1, 'correction', 'name', 'Atelier Verbeke', 'Our new name') returning id`,
      [shop],
    )
    const decided = await decideReport(
      app,
      editor,
      report!.id,
      "approved",
      "Checked it",
      "",
      "Drukkerij West",
    )
    expect(decided.outcome).toBe("privacy_match")
    const [after] = await db.asAdmin<{ name: string }>(
      "select name from public.shops where id = $1",
      [shop],
    )
    expect(after!.name).toBe("Drukkerij West")
  })

  it("a cleared match covers what was reviewed: a later rename to the removed name waits again", async () => {
    // A different legal entity in the same building, cleared for its location only.
    const shop = await listing("Kopiecentrum Zuid", {
      status: "published",
      point: [AT[0] + 0.0001, AT[1]],
    })
    expect(await privacyFlag(app, editor, shop)).toBe(true)
    expect(
      await clearPrivacyMatch(
        app,
        admin,
        shop,
        removed,
        "A different legal entity (new company number) in the building.",
      ),
    ).toBe("done")
    expect(await gate(shop)).toBeNull()
    const [{ slug }] = await db.asAdmin<{ slug: string }>(
      "select slug from public.shops where id = $1",
      [shop],
    )
    expect(
      (await renameListing(app, editor, shop, slug, "Atelier Verbeke BV", "Renamed")).outcome,
    ).toBe("privacy_match")
  })

  it("an erased detail cannot come back through a description correction of a matching published listing", async () => {
    const shop = await listing("Kopiecentrum Noord", {
      status: "published",
      point: [AT[0] + 0.00012, AT[1]],
    })
    await clearPrivacyMatch(
      app,
      admin,
      shop,
      removed,
      "A different legal entity (new company number) in the building.",
    )
    const [report] = await db.asAdmin<{ id: string }>(
      `insert into public.reports (shop_id, kind, field, suggested_value, details)
       values ($1, 'correction', 'description', 'Ask for Jan Verbeke at the counter.', 'New text') returning id`,
      [shop],
    )
    expect(
      (await decideReport(app, editor, report!.id, "approved", "Checked it", "")).outcome,
    ).toBe("privacy_erased")
    const [after] = await db.asAdmin<{ description: string | null }>(
      "select description from public.shops where id = $1",
      [shop],
    )
    expect(after!.description).toBeNull()
    // An ordinary description correction still goes through.
    const [plain] = await db.asAdmin<{ id: string }>(
      `insert into public.reports (shop_id, kind, field, suggested_value, details)
       values ($1, 'correction', 'description', 'Copies and posters while you wait.', 'New text') returning id`,
      [shop],
    )
    expect((await decideReport(app, editor, plain!.id, "approved", "Checked it", "")).outcome).toBe(
      "done",
    )
  })

  it("bypass: an owner's harmless email does not carry the removed business's erased phone along with it", async () => {
    const shop = await listing("Kopiecentrum West", {
      status: "published",
      point: [AT[0] + 0.00011, AT[1]],
    })
    await clearPrivacyMatch(
      app,
      admin,
      shop,
      removed,
      "A different legal entity (new company number) in the building.",
    )
    await db.asAdmin(
      `insert into public.erased_details (shop_id, field, value_hash, words)
       select $1, 'public_phone', public.erased_hash(w), cardinality(string_to_array(w, ' '))
       from public.erased_words('+32 9 123 45 67', 'BE') w`,
      [removed],
    )
    const owner = await verifiedAccount(db, run, `${run}-owner@privacy-gate.example.test`)
    owners.push(owner.userId)
    await db.asAdmin(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
      [shop, owner.userId],
    )
    const [email] = await db.asAdmin<{ id: string }>(
      `insert into public.reports (shop_id, kind, field, suggested_value, details, owner_id)
       values ($1, 'correction', 'public_email', 'hello@kopiecentrum-west.example', 'Owner edit', $2),
              ($1, 'correction', 'public_phone', '+32 9 123 45 67', 'Owner edit', $2)
       returning id`,
      [shop, owner.userId],
    )
    expect((await decideReport(app, editor, email!.id, "approved", "Checked it", "")).outcome).toBe(
      "privacy_erased",
    )
    const [after] = await db.asAdmin<{ e: string | null; p: string | null }>(
      "select public_email as e, public_phone as p from public.shops where id = $1",
      [shop],
    )
    expect(after).toEqual({ e: null, p: null })
  })

  it("a fix to a public listing is judged by what it applies, not by what the listing already shows", async () => {
    // Published (and cleared) while its description already holds a value erased from the removed listing.
    const shop = await listing("Kopiecentrum Oost", {
      status: "published",
      point: [AT[0] + 0.00013, AT[1]],
      description: "Formerly run by Jan Verbeke.",
    })
    await clearPrivacyMatch(
      app,
      admin,
      shop,
      removed,
      "A different legal entity (new company number) in the building.",
    )
    const [fix] = await db.asAdmin<{ id: string }>(
      `insert into public.reports (shop_id, kind, field, suggested_value, details)
       values ($1, 'correction', 'description', 'Copies and posters while you wait.', 'New text') returning id`,
      [shop],
    )
    expect((await decideReport(app, editor, fix!.id, "approved", "Checked it", "")).outcome).toBe(
      "done",
    )
    const [after] = await db.asAdmin<{ d: string }>(
      "select description as d from public.shops where id = $1",
      [shop],
    )
    expect(after!.d).toBe("Copies and posters while you wait.")
  })

  it("an erased detail never comes back, cleared or not", async () => {
    const shop = await listing("Verbeke Print", {
      website: "https://atelier-verbeke.example",
      description: "Run by Jan Verbeke since 1990.",
    })
    expect(await gate(shop)).toBe("privacy_erased")
    await clearPrivacyMatch(
      app,
      admin,
      shop,
      removed,
      "Reviewed: a namesake business across town, different owner.",
    )
    expect(await gate(shop)).toBe("privacy_erased")
    expect(await changeStatus(app, editor, shop, "draft", "Publishing")).toBe("privacy_erased")
    expect(await privacyFlag(app, editor, shop)).toBe(true) // the editor sees that it waits
  })
})
