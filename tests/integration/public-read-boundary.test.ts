import { createClient } from "@supabase/supabase-js"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

// TEST-SEAMS S4 (part): what the public roles can read and write through REST and resource embedding (ADR-0007 §2 and
// its amendment). Grants, RLS and the projection owner are tested in supabase/tests/public_access.test.sql.
// Owner and editor scopes follow in ticket 10.
const API_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const anon = createClient(API_URL, ANON_KEY, options)
const service = createClient(API_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, options)

// A signed-in user with no role yet: `authenticated` must see no more than `anon`. Signed in the way owners are: a
// one-time link from the admin API (password sign-in is off, ticket 07).
const signedIn = createClient(API_URL, ANON_KEY, options)
let userId = ""
beforeAll(async () => {
  const link = await service.auth.admin.generateLink({
    type: "magiclink",
    email: `boundary-${Date.now()}@example.com`,
  })
  if (link.error) throw link.error
  userId = link.data.user.id
  const signIn = await signedIn.auth.verifyOtp({
    token_hash: link.data.properties.hashed_token,
    type: link.data.properties.verification_type as "signup",
  })
  if (signIn.error) throw signIn.error
})
afterAll(async () => {
  if (userId) await service.auth.admin.deleteUser(userId)
})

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

// Every row of every relation, as the service role sees it: the before/after comparison for write attempts.
const RELATIONS = [
  "shops",
  "shop_capabilities",
  "places",
  "taxonomy_terms",
  "taxonomy_groups",
  "sources",
]
const snapshot = async () =>
  Promise.all(RELATIONS.map(async (r) => (await service.from(r).select("*")).data))

describe.each([
  ["anon", anon],
  ["authenticated", signedIn],
])("public read boundary (%s)", (_role, db) => {
  it("cannot select from the listing tables", async () => {
    for (const table of ["shops", "shop_capabilities"]) {
      const { error } = await db.from(table).select("*").limit(1)
      expect(error?.code, table).toBe("42501")
    }
  })

  it("reads published shops through the projection, with exactly the allowlisted columns", async () => {
    const { data, error, count } = await db
      .from("public_shops")
      .select("*", { count: "exact" })
      .order("slug")
    expect(error).toBeNull()
    // Exactly the published fixtures (ticket 06), read with the service role for comparison.
    const published = await service
      .from("shops")
      .select("id, slug")
      .eq("listing_status", "published")
      .order("slug")
    expect(data?.map((s) => s.slug)).toEqual(published.data!.map((s) => s.slug))
    expect(count).toBe(published.data!.length)
    expect(Object.keys(data![0]).sort()).toEqual([...PUBLIC_SHOP_COLUMNS].sort())
    const capabilities = await db.from("public_shop_capabilities").select("*")
    expect(Object.keys(capabilities.data![0]).sort()).toEqual([...PUBLIC_CAPABILITY_COLUMNS].sort())
    const publishedIds = new Set(published.data!.map((s) => s.id))
    expect(capabilities.data!.map((c) => c.shop_id)).toContain(D01)
    for (const { shop_id } of capabilities.data!)
      expect(publishedIds.has(shop_id), shop_id).toBe(true)
  })

  it("cannot find an unpublished shop by filtering the projections", async () => {
    const queries = [
      db.from("public_shops").select("slug").eq("slug", "demo-draft-17"),
      db.from("public_shops").select("slug").eq("id", D17),
      db.from("public_shops").select("slug").or("slug.like.*draft*,name.ilike.*draft*"),
      db.from("public_shop_capabilities").select("term_id").eq("shop_id", D17),
    ]
    for (const { data, error } of await Promise.all(queries)) {
      expect(error).toBeNull()
      expect(data).toEqual([])
    }
  })

  it("cannot reach the listing tables or unpublished shops through resource embedding", async () => {
    for (const [relation, select] of [
      ["places", "slug, shops(slug)"],
      ["taxonomy_terms", "id, shop_capabilities(shop_id)"],
      ["sources", "name, shop_capabilities(shop_id)"],
    ]) {
      const { data, error } = await db.from(relation).select(select)
      expect(data, relation).toBeNull()
      expect(error?.code, relation).toBe("42501")
    }
    // The one embedding the public roles can reach goes through the projection: published shops only, so never D17
    // (draft) or D15 (suppressed), whose capabilities exist.
    const terms = await db.from("taxonomy_terms").select("id, public_shop_capabilities(shop_id)")
    expect(terms.error).toBeNull()
    const embedded = terms.data!.flatMap((t) => t.public_shop_capabilities.map((c) => c.shop_id))
    expect(embedded).toContain(D01)
    expect(embedded).not.toContain(D17)
    expect(embedded).not.toContain("d0000000-0000-4000-8000-000000000015")
  })

  it("has no GraphQL endpoint (pg_graphql is not enabled; enabling it needs its own boundary test)", async () => {
    const session = (await db.auth.getSession()).data.session
    const res = await fetch(`${API_URL}/graphql/v1`, {
      method: "POST",
      headers: {
        apikey: ANON_KEY,
        authorization: `Bearer ${session?.access_token ?? ANON_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ query: "{ __typename }" }),
    })
    expect(await res.json()).toEqual({
      errors: [{ message: "pg_graphql extension is not enabled." }],
    })
  })

  it("cannot change any table or view", async () => {
    const before = await snapshot()
    // [relation, a real text column]: the tables refuse on privilege; the views are not updatable either.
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
      const row: object = { [column]: "changed" }
      const writes = await Promise.all([
        db.from(relation).insert(row),
        db.from(relation).update(row).neq(column, "changed"),
        db.from(relation).delete().neq(column, "changed"),
      ])
      for (const { error } of writes) {
        if (relation.startsWith("public_")) expect(error, relation).not.toBeNull()
        else expect(error?.code, relation).toBe("42501")
      }
    }
    expect(await snapshot()).toEqual(before)
  })
})
