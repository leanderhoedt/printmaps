import { afterAll, describe, expect, it } from "vitest"

import { testDb } from "../support/db"

// TEST-SEAMS S4 (part) on the Neon schema (tickets 81, 82; ADR-0007 §2, ADR-0008): what the public role (atlas_public,
// which every public page reads through) can read and change. Grants, RLS and the projection owner are pinned in
// db/tests/public_access.test.sql. There is no database API for browsers any more (no REST, no GraphQL, no anon key),
// so the boundary is this role's privileges plus the server code; the bundle scan keeps database URLs out of browsers.
const db = testDb()
afterAll(() => db.end())

const D01 = "d0000000-0000-4000-8000-000000000001"
const D17 = "d0000000-0000-4000-8000-000000000017" // draft, with one capability in the seed

// The public projection's allowlist: everything a visitor may see about a published shop, nothing else.
const PUBLIC_SHOP_COLUMNS = [
  "id",
  "slug",
  "name",
  "place_name",
  "postal_code",
  "location_precision",
  "website",
  "public_email",
  "public_phone",
  "description",
  "claim_status",
  "claimed_at",
  "last_checked_at",
  "last_owner_update_at",
  "owner_confirmed_at", // ticket 94 (D-058): the date an owner confirmed the details are current
  "is_demo",
  // Ticket 09: the breadcrumb's place link, the address's country and the masthead's catalogue number.
  "place_slug",
  "country",
  "catalogue_number",
]
const PUBLIC_CAPABILITY_COLUMNS = [
  "shop_id",
  "term_id",
  "label",
  "kind",
  "sort",
  "provision",
  "evidence_level",
  "confirmed_at",
  "source_name",
]
const RELATIONS = [
  "shops",
  "shop_capabilities",
  "places",
  "taxonomy_terms",
  "taxonomy_groups",
  "sources",
]
const snapshot = () =>
  Promise.all(RELATIONS.map((r) => db.asAdmin(`select * from public.${r} order by 1, 2`)))
const denied = (sql: string, values: unknown[] = []) =>
  expect(db.asPublic(sql, values)).rejects.toMatchObject({ code: "42501" })

describe("public read boundary (atlas_public)", () => {
  it("cannot select from the listing tables", async () => {
    for (const table of [
      "shops",
      "shop_capabilities",
      "submissions",
      "role_assignments",
      "audit_events",
    ])
      await denied(`select * from public.${table} limit 1`)
    await denied('select * from auth."user" limit 1')
  })

  it("reads published shops through the projection, with exactly the allowlisted columns", async () => {
    const shops = await db.asPublic("select * from public.public_shops order by slug")
    const published = await db.asAdmin<{ id: string; slug: string }>(
      "select id, slug from public.shops where listing_status = 'published' order by slug",
    )
    expect(shops.map((s) => s.slug)).toEqual(published.map((s) => s.slug))
    expect(Object.keys(shops[0]!).sort()).toEqual([...PUBLIC_SHOP_COLUMNS].sort())
    const capabilities = await db.asPublic<{ shop_id: string }>(
      "select * from public.public_shop_capabilities",
    )
    expect(Object.keys(capabilities[0]!).sort()).toEqual([...PUBLIC_CAPABILITY_COLUMNS].sort())
    const publishedIds = new Set(published.map((s) => s.id))
    expect(capabilities.map((c) => c.shop_id)).toContain(D01)
    for (const { shop_id } of capabilities) expect(publishedIds.has(shop_id), shop_id).toBe(true)
  })

  it("cannot find an unpublished shop by filtering the projections", async () => {
    for (const [sql, values] of [
      ["select slug from public.public_shops where slug = $1", ["demo-draft-17"]],
      ["select slug from public.public_shops where id = $1", [D17]],
      [
        "select slug from public.public_shops where slug like '%draft%' or name ilike '%draft%'",
        [],
      ],
      ["select term_id from public.public_shop_capabilities where shop_id = $1", [D17]],
    ] as const)
      expect(await db.asPublic(sql, [...values])).toEqual([])
  })

  it("cannot change any table or view", async () => {
    const before = await snapshot()
    for (const [relation, column] of [
      ["shops", "name"],
      ["shop_capabilities", "term_id"],
      ["places", "name_en"],
      ["taxonomy_terms", "label"],
      ["taxonomy_groups", "label"],
      ["sources", "name"],
      ["public_shops", "name"],
      ["public_shop_capabilities", "label"],
    ]) {
      for (const sql of [
        `insert into public.${relation} (${column}) values ('changed')`,
        `update public.${relation} set ${column} = 'changed'`,
        `delete from public.${relation}`,
      ])
        await expect(db.asPublic(sql), sql).rejects.toBeDefined()
    }
    expect(await snapshot()).toEqual(before)
  })
})
