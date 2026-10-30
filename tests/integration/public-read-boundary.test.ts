import { createClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"

// TEST-SEAMS S4 (part): what the public anon key can read and write. Owner and editor scopes follow in ticket 10.
const anon = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  { auth: { persistSession: false } },
)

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
]

describe("public read boundary (anon)", () => {
  it("cannot select from the base shops table", async () => {
    const { error } = await anon.from("shops").select("id").limit(1)
    expect(error?.code).toBe("42501")
  })

  it("reads published shops through public_shops, with exactly the allowlisted columns", async () => {
    const { data, error } = await anon.from("public_shops").select("*").order("slug")
    expect(error).toBeNull()
    expect(data?.map((s) => s.slug)).toEqual(["demo-print-house-01"])
    expect(Object.keys(data![0]).sort()).toEqual([...PUBLIC_SHOP_COLUMNS].sort())
  })

  it("reads capabilities of published shops only", async () => {
    const { data, error } = await anon.from("public_shop_capabilities").select("shop_id")
    expect(error).toBeNull()
    expect(new Set(data?.map((c) => c.shop_id))).toEqual(
      new Set(["d0000000-0000-4000-8000-000000000001"]),
    )
  })

  it("cannot change data", async () => {
    const { error } = await anon
      .from("shops")
      .update({ name: "Changed" })
      .eq("slug", "demo-print-house-01")
    expect(error?.code).toBe("42501")
    const { data } = await anon
      .from("public_shops")
      .select("name")
      .eq("slug", "demo-print-house-01")
      .single()
    expect(data?.name).toBe("Demo Print House 01")
  })
})
