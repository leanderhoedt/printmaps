import { createClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"

import type { Database } from "../../lib/db/types"

// Ticket 08 (FR-006, FR-010, FR-011, FR-032, FR-049; ADR-0005; TEST-SEAMS S1) against the local stack: the ranking
// order, what never appears, what cannot change the order, and what the public roles can reach.
const API_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const anon = createClient<Database>(API_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options)
const service = createClient<Database>(API_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, options)
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`

const search = async (place: string) => {
  const { data, error } = await anon.rpc("search_shops", { place_slug: place })
  if (error) throw new Error(error.message)
  return data
}
const order = async (place: string) => (await search(place)).map((r) => r.id)

describe("Explore search (S1)", () => {
  it("orders Ghent by ranking distance, then name, then id; never shows unpublished listings", async () => {
    const rows = await search("ghent")
    const ids = rows.map((r) => r.id)
    // The scenario-1 shops keep their documented relative order (D01, D07, D09, D03), city-level D14 and D10 after.
    const at = (n: number) => ids.indexOf(D(n))
    expect(
      [at(1), at(7), at(9), at(3), at(14), at(10)].every(
        (v, i, a) => v >= 0 && (i === 0 || v > a[i - 1]!),
      ),
    ).toBe(true)
    for (const hidden of [15, 16, 17, 20, 22]) expect(ids, `D${hidden}`).not.toContain(D(hidden))
    const distances = rows.map((r) => r.distance_m)
    expect(distances).toEqual([...distances].sort((a, b) => a - b))
  })

  it("ranks city-level listings by their expected distance, R·f(0), never 0, and breaks the tie by name", async () => {
    const rows = await search("ghent")
    const d10 = rows.find((r) => r.id === D(10))!
    const d14 = rows.find((r) => r.id === D(14))!
    // Ghent: 156 km², R = √(156/π) ≈ 7.047 km; f(0) = 2/3 (ADR-0005): ≈ 4.698 km.
    const expected = Math.sqrt((156 * 1e6) / Math.PI) * (2 / 3)
    expect(d10.distance_m).toBeCloseTo(expected, -1)
    expect(d14.distance_m).toBe(d10.distance_m)
    const ids = rows.map((r) => r.id)
    expect(ids.indexOf(D(14))).toBe(ids.indexOf(D(10)) - 1) // "Demo Home Studio 14" before "Demo Quick Print 10"
  })

  it("returns at most 50 rows, with the total of all matches (FR-046)", async () => {
    const all = await search("ghent")
    const two = await anon.rpc("search_shops", { place_slug: "ghent", result_limit: 2 })
    expect(two.data!.map((r) => r.id)).toEqual(all.slice(0, 2).map((r) => r.id))
    expect(two.data!.every((r) => r.total === all.length)).toBe(true)
    const many = await anon.rpc("search_shops", { place_slug: "ghent", result_limit: 100000 })
    expect(many.data!.length).toBeLessThanOrEqual(50)
    const none = await anon.rpc("search_shops", { place_slug: "ghent", result_limit: -5 })
    expect(none.data).toHaveLength(1) // clamped to at least one row
  })

  it("without a known place, lists every published shop by name", async () => {
    const rows = await search("")
    expect(rows.every((r) => r.distance_m === null)).toBe(true)
    const { data: names } = await anon.from("public_shops").select("id, name")
    const byId = new Map(names!.map((s) => [s.id, s.name!]))
    const listed = rows.map((r) => byId.get(r.id)!.toLowerCase())
    expect(listed).toEqual([...listed].sort())
    expect(rows).toHaveLength(names!.length)
  })

  it("ranking invariance: claims, capabilities, recency and completeness never change the order (FR-011, FR-032)", async () => {
    const before = await order("ghent")
    const { data: d07 } = await service
      .from("shops")
      .select("claim_status, claimed_at")
      .eq("id", D(7))
      .single()
    const { data: d10 } = await service
      .from("shops")
      .select("description, last_checked_at, last_owner_update_at")
      .eq("id", D(10))
      .single()
    const extra = ["foil", "binding", "lamination", "spot_uv", "emboss_deboss"].map((term_id) => ({
      shop_id: D(3),
      term_id,
      provision: "in_house" as const,
      evidence_level: "owner_declared" as const,
      confirmed_at: "2026-10-30",
    }))
    try {
      const claimed = await service
        .from("shops")
        .update({ claim_status: "approved", claimed_at: "2026-10-30" })
        .eq("id", D(7))
      expect(claimed.error).toBeNull()
      const completed = await service
        .from("shops")
        .update({
          description: "A long, complete description.",
          last_checked_at: "2026-10-31",
          last_owner_update_at: "2026-10-31",
        })
        .eq("id", D(10))
      expect(completed.error).toBeNull()
      const inserted = await service
        .from("shop_capabilities")
        .upsert(extra, { ignoreDuplicates: true })
      expect(inserted.error).toBeNull()
      expect(await order("ghent")).toEqual(before)
    } finally {
      await service.from("shops").update(d07!).eq("id", D(7))
      await service.from("shops").update(d10!).eq("id", D(10))
      await service
        .from("shop_capabilities")
        .delete()
        .eq("shop_id", D(3))
        .in(
          "term_id",
          extra.map((c) => c.term_id),
        )
        .eq("confirmed_at", "2026-10-30")
    }
  })

  it("perturbation: moving a city-level listing's private point changes no public output (ADR-0005)", async () => {
    const before = await search("ghent")
    const { data: original } = await service
      .from("shops")
      .select("location")
      .eq("id", D(14))
      .single()
    try {
      // Antwerp, 50 km away: if the stored point leaked into ranking, D14 would move.
      const moved = await service
        .from("shops")
        .update({ location: "SRID=4326;POINT(4.4025 51.2194)" as never })
        .eq("id", D(14))
      expect(moved.error).toBeNull()
      expect(await search("ghent")).toEqual(before)
    } finally {
      await service
        .from("shops")
        .update({ location: original!.location as never })
        .eq("id", D(14))
    }
  })

  it("the public roles reach the search only: not the ranking source, the stored point or the helpers", async () => {
    expect((await anon.from("shop_ranking_source" as never).select("*")).error).not.toBeNull()
    expect((await anon.from("shops").select("location")).error?.code).toBe("42501")
    expect(
      (await anon.rpc("expected_distance_factor" as never, { u: 0 } as never)).error,
    ).not.toBeNull()
    const rows = await search("ghent")
    expect(Object.keys(rows[0]!).sort()).toEqual(["distance_m", "id", "total"]) // ids, distances and the count only
  })
})
