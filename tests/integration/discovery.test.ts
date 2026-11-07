import { afterAll, describe, expect, it } from "vitest"

import { testDb } from "../support/db"

// Ticket 08 (FR-006, FR-010, FR-011, FR-032, FR-049; ADR-0005; TEST-SEAMS S1) on the Neon schema (ticket 82): the
// ranking order, what never appears, what cannot change the order, and what the public role can reach.
const db = testDb()
afterAll(() => db.end())
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
type Ranked = { id: string; distance_m: number | null; total: number }

const search = (place: string, limit?: number) =>
  limit === undefined
    ? db.asPublic<Ranked>("select id, distance_m, total from public.search_shops($1)", [place])
    : db.asPublic<Ranked>("select id, distance_m, total from public.search_shops($1, $2)", [
        place,
        limit,
      ])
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
    const distances = rows.map((r) => r.distance_m!)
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
    const two = await search("ghent", 2)
    expect(two.map((r) => r.id)).toEqual(all.slice(0, 2).map((r) => r.id))
    expect(two.every((r) => r.total === all.length)).toBe(true)
    expect((await search("ghent", 100000)).length).toBeLessThanOrEqual(50)
    expect(await search("ghent", -5)).toHaveLength(1) // clamped to at least one row
  })

  it("without a known place, lists every published shop by name", async () => {
    const rows = await search("")
    expect(rows.every((r) => r.distance_m === null)).toBe(true)
    const names = await db.asPublic<{ id: string; name: string }>(
      "select id, name from public.public_shops",
    )
    const byId = new Map(names.map((s) => [s.id, s.name]))
    const listed = rows.map((r) => byId.get(r.id)!.toLowerCase())
    expect(listed).toEqual([...listed].sort())
    expect(rows).toHaveLength(names.length)
  })

  it("ranking invariance: claims, capabilities, recency and completeness never change the order (FR-011, FR-032)", async () => {
    const before = await order("ghent")
    const [d07] = await db.asAdmin(
      "select claim_status, claimed_at from public.shops where id = $1",
      [D(7)],
    )
    const [d10] = await db.asAdmin(
      "select description, last_checked_at, last_owner_update_at from public.shops where id = $1",
      [D(10)],
    )
    const extra = ["foil", "binding", "lamination", "spot_uv", "emboss_deboss"]
    try {
      await db.asAdmin(
        "update public.shops set claim_status = 'approved', claimed_at = '2026-10-30' where id = $1",
        [D(7)],
      )
      await db.asAdmin(
        `update public.shops set description = 'A long, complete description.', last_checked_at = '2026-10-31',
           last_owner_update_at = '2026-10-31' where id = $1`,
        [D(10)],
      )
      await db.asAdmin(
        `insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, confirmed_at)
         select $1, t, 'in_house', 'owner_declared', '2026-10-30' from unnest($2::text[]) t
         where exists (select 1 from public.taxonomy_terms where id = t)
         on conflict do nothing`,
        [D(3), extra],
      )
      expect(await order("ghent")).toEqual(before)
    } finally {
      await db.asAdmin("update public.shops set claim_status = $2, claimed_at = $3 where id = $1", [
        D(7),
        d07!.claim_status,
        d07!.claimed_at,
      ])
      await db.asAdmin(
        `update public.shops set description = $2, last_checked_at = $3, last_owner_update_at = $4 where id = $1`,
        [D(10), d10!.description, d10!.last_checked_at, d10!.last_owner_update_at],
      )
      await db.asAdmin(
        `delete from public.shop_capabilities where shop_id = $1 and term_id = any($2::text[])
           and confirmed_at = '2026-10-30'`,
        [D(3), extra],
      )
    }
  })

  it("perturbation: moving a city-level listing's private point changes no public output (ADR-0005)", async () => {
    const before = await search("ghent")
    const [original] = await db.asAdmin<{ location: string }>(
      "select location from public.shops where id = $1",
      [D(14)],
    )
    try {
      // Antwerp, 50 km away: if the stored point leaked into ranking, D14 would move.
      await db.asAdmin(
        "update public.shops set location = 'SRID=4326;POINT(4.4025 51.2194)' where id = $1",
        [D(14)],
      )
      expect(await search("ghent")).toEqual(before)
    } finally {
      await db.asAdmin("update public.shops set location = $2 where id = $1", [
        D(14),
        original!.location,
      ])
    }
  })

  it("the public role reaches the search only: not the ranking source, the stored point or the helpers", async () => {
    const denied = (sql: string) =>
      expect(db.asPublic(sql)).rejects.toMatchObject({ code: "42501" })
    await denied("select * from public.shop_ranking_source")
    await denied("select location from public.shops")
    await denied("select public.expected_distance_factor(0)")
    const [row] = await db.asPublic("select * from public.search_shops('ghent')")
    expect(Object.keys(row!).sort()).toEqual([
      "distance_m",
      "id",
      "marker_lat",
      "marker_lng",
      "total",
    ]) // and where the marker goes (ticket 11)
    const [count] = await db.asPublic(
      "select * from public.search_scope_counts('ghent', array[15])",
    )
    expect(Object.keys(count!).sort()).toEqual(["km", "shops"]) // counts only, never a shop
    await denied("select public.in_scope(true, false, 0, 15)")
  })
})

// Ticket 89 (D-045): a place search lists the shops in that place and nearby, not the whole country, and widens on
// request: 15, 30 and 60 km, then everywhere. Inclusion uses the ranking distance (ADR-0005) and the shop's place,
// never a stored private point; the order inside a scope is the unscoped order.
describe("Place-search scope (ticket 89, D-045)", () => {
  const within = (place: string, km: number | null) =>
    db.asPublic<Ranked>("select * from public.search_shops($1, 50, $2)", [place, km])
  const counts = async (place: string) =>
    (
      await db.asPublic<{ km: number | null; shops: number }>(
        "select * from public.search_scope_counts($1, array[15, 30, 60, null]::integer[]) order by km nulls last",
        [place],
      )
    ).map((r) => [r.km, r.shops])
  const GHENT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 18, 19, 21].map(D)

  it("by default lists Ghent and its surroundings only", async () => {
    const rows = await within("ghent", 15)
    expect(rows.map((r) => r.id).sort()).toEqual([...GHENT].sort())
    expect(rows.every((r) => r.total === GHENT.length)).toBe(true)
  })

  it("counts what each step reaches, so the page can skip a step that adds nothing", async () => {
    expect(await counts("ghent")).toEqual([
      [15, GHENT.length],
      [30, GHENT.length],
      [60, GHENT.length + 2], // Brussels (D13) and Antwerp (D12), about 50 km away
      [null, 17], // and Liège (D11)
    ])
    expect(await counts("rotterdam")).toEqual([
      [15, 0],
      [30, 0],
      [60, 0],
      [null, 17],
    ])
    expect(await counts("nowhere")).toEqual([])
  })

  it("widens to 30 and 60 km, then everywhere, reproducing the unscoped order at every step", async () => {
    const all = (await search("ghent")).map((r) => r.id)
    for (const [km, expected] of [
      [30, GHENT.length],
      [60, GHENT.length + 2],
      [null, 17],
    ] as const) {
      const ids = (await within("ghent", km)).map((r) => r.id)
      expect(ids, `${km} km`).toHaveLength(expected)
      expect(ids, `${km} km keeps the order`).toEqual(all.filter((id) => ids.includes(id)))
    }
  })

  it("always includes the searched place's own shops, however small the radius", async () => {
    const ids = (await within("ghent", 1)).map((r) => r.id)
    expect(ids.sort()).toEqual([...GHENT].sort())
  })

  it("the ranking distance decides at the boundary: an exact shop's point, a city-level shop's expected distance", async () => {
    for (const [place, shop] of [
      ["ghent", D(13)], // exact, in Brussels
      ["brussels", D(14)], // city level, in Ghent: its expected distance, not a point
    ] as const) {
      const meters = (await search(place)).find((r) => r.id === shop)!.distance_m!
      const ids = async (km: number) => (await within(place, km)).map((r) => r.id)
      const [short, inside] = [Math.floor(meters / 1000), Math.ceil(meters / 1000)]
      expect(await ids(short), `${place}: just short`).not.toContain(shop)
      expect(await ids(inside), `${place}: just inside`).toContain(shop)
      // The counts apply the same rule: they equal the list at both radii.
      const counted = await db.asPublic<{ shops: number }>(
        "select shops from public.search_scope_counts($1, array[$2, $3]::integer[]) order by km",
        [place, short, inside],
      )
      expect(counted.map((r) => r.shops)).toEqual([
        (await ids(short)).length,
        (await ids(inside)).length,
      ])
    }
  })

  it("a city-level listing's private point never decides whether it is in scope", async () => {
    const before = await within("brussels", 15)
    const [original] = await db.asAdmin<{ location: string }>(
      "select location from public.shops where id = $1",
      [D(14)],
    )
    try {
      // D14 is a city-level Ghent listing; a stored point in Brussels must not bring it into a Brussels search.
      await db.asAdmin(
        "update public.shops set location = 'SRID=4326;POINT(4.3517 50.8503)' where id = $1",
        [D(14)],
      )
      expect(await within("brussels", 15)).toEqual(before)
      expect((await within("brussels", 15)).map((r) => r.id)).not.toContain(D(14))
    } finally {
      await db.asAdmin("update public.shops set location = $2 where id = $1", [
        D(14),
        original!.location,
      ])
    }
  })
})

// Ticket 11 (ADR-0005 §1, §4, FR-014): the search also says where each result's marker goes. An exact listing at its
// published point; a city-level listing at its place's public reference point, never its stored point; a hidden
// listing has no marker. The map draws only these, for the current results.
describe("Map markers (ticket 11)", () => {
  type Marked = Ranked & { marker_lng: number | null; marker_lat: number | null }
  const markers = async (place: string) =>
    new Map(
      (await db.asPublic<Marked>("select * from public.search_shops($1, 50, null)", [place])).map(
        (r) => [r.id, r.marker_lng === null ? null : [r.marker_lng, r.marker_lat]],
      ),
    )
  const point = async (id: string) => {
    const [row] = await db.asAdmin<{ lng: number; lat: number }>(
      `select extensions.st_x(location::extensions.geometry) as lng,
              extensions.st_y(location::extensions.geometry) as lat from public.shops where id = $1`,
      [id],
    )
    return [row!.lng, row!.lat]
  }
  const GHENT_REFERENCE = [3.725, 51.054]

  it("puts an exact listing at its point and a city-level one at its place's reference point", async () => {
    const at = await markers("ghent")
    expect(at.get(D(1))).toEqual(await point(D(1)))
    for (const city of [D(10), D(14)]) {
      expect(at.get(city), city).toEqual(GHENT_REFERENCE)
      expect(at.get(city), city).not.toEqual(await point(city))
    }
  })

  it("gives a hidden listing no marker, though it stays in the list", async () => {
    await db.asAdmin("update public.shops set location_precision = 'hidden' where id = $1", [D(14)])
    try {
      const at = await markers("ghent")
      expect(at.has(D(14))).toBe(true)
      expect(at.get(D(14))).toBeNull()
    } finally {
      await db.asAdmin("update public.shops set location_precision = 'city' where id = $1", [D(14)])
    }
  })
})
