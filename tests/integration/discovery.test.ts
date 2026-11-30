import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import { parseApiQuery } from "../../lib/discovery/api-query"
import { getFacetOptions } from "../../lib/discovery/facets"
import { parseQuery, searchFor, type Search } from "../../lib/discovery/query"
import { scopeSteps, searchShops, viewCityLevel } from "../../lib/discovery/search"
import { withPlaces } from "../../lib/gazetteer"
import type { Places } from "../../lib/places"
import { testDb } from "../support/db"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} })) // getFacetOptions, outside Next.js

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
      "name_key",
      "remaining",
      "tier",
      "total",
    ]) // and where the marker goes (ticket 11), the keys and count a page needs (ticket 15) and the text tier (12)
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

// Ticket 15 (FR-046, FR-008, FR-011; TEST-SEAMS S1): the search pages by keyset on its own order keys (ranking distance,
// normalised name, id; "name" drops the distance), so pages never overlap or skip, even when listings change between
// two pages. A box takes longitude first and holds a city-level listing only under ADR-0005 §5.
describe("Pages, sort and box (ticket 15)", () => {
  type Row = Ranked & { name_key: string; remaining: number }
  type Page = {
    place?: string
    km?: number | null
    byName?: boolean
    limit?: number
    after?: Row
    bbox?: number[]
  }
  const page = (p: Page) =>
    db.asPublic<Row>(
      `select * from public.search_shops(place_slug => $1, result_limit => $2, within_km => $3, by_name => $4,
         after_distance_m => $5, after_name_key => $6, after_id => $7, bbox => $8)`,
      [
        p.place ?? "",
        p.limit ?? 50,
        p.km ?? null,
        p.byName ?? false,
        p.after?.distance_m ?? null,
        p.after?.name_key ?? null,
        p.after?.id ?? null,
        p.bbox ?? null,
      ],
    )
  /** Every page of `limit` rows from `after`, followed by keyset to the end. */
  const walk = async (p: Page) => {
    const pages: Row[][] = []
    for (let after = p.after; pages.length < 50;) {
      const rows = await page({ ...p, after })
      if (!rows.length) break
      pages.push(rows)
      after = rows.at(-1)
    }
    return pages
  }
  const GHENT_BOX = [3.65, 51.0, 3.8, 51.1]

  it("pages of two concatenate to the whole list, without a repeat or a gap, in every order", async () => {
    for (const p of [
      { place: "ghent" },
      { place: "ghent", byName: true },
      { place: "" },
      { place: "brussels", km: 60 },
      { place: "ghent", km: 15, byName: true },
    ]) {
      const all = await page(p)
      const pages = await walk({ ...p, limit: 2 })
      expect(
        pages.flat().map((r) => r.id),
        JSON.stringify(p),
      ).toEqual(all.map((r) => r.id))
      // The total is the whole scope on every page; what remains shrinks by the page before.
      expect(pages.flat().every((r) => Number(r.total) === all.length)).toBe(true)
      expect(pages.map((rows) => Number(rows[0]!.remaining))).toEqual(
        pages.map((_, i) => all.length - 2 * i),
      )
    }
  })

  it("sorts by normalised name, then id, on request, and still reports the ranking distance", async () => {
    const rows = await page({ place: "ghent", byName: true })
    const keys = rows.map((r) => r.name_key)
    expect(keys).toEqual([...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
    expect(rows.every((r) => r.distance_m !== null)).toBe(true)
    expect(rows.map((r) => r.id).sort()).toEqual(
      (await page({ place: "ghent" })).map((r) => r.id).sort(),
    )
  })

  it("continues after the last row it showed when listings are suppressed between two pages", async () => {
    const all = (await page({ place: "ghent" })).map((r) => r.id)
    const first = await page({ place: "ghent", limit: 4 })
    const [gone, later] = [all[1]!, all[6]!] // one on the first page, one still to come
    await db.asAdmin("update public.shops set listing_status = 'suppressed' where id = any($1)", [
      [gone, later],
    ])
    try {
      const rest = (await walk({ place: "ghent", limit: 4, after: first.at(-1) }))
        .flat()
        .map((r) => r.id)
      expect(rest).toEqual(all.slice(4).filter((id) => id !== later))
    } finally {
      await db.asAdmin("update public.shops set listing_status = 'published' where id = any($1)", [
        [gone, later],
      ])
    }
  })

  it("keeps the scope's total on a page past the end, when the rest was suppressed after the link was made", async () => {
    const first = await searchShops({ place: "ghent", radiusKm: 15, sort: "name", pageSize: 12 })
    expect(first.next).not.toBeNull()
    const rest = (await page({ place: "ghent", km: 15, byName: true })).slice(12).map((r) => r.id)
    await db.asAdmin("update public.shops set listing_status = 'suppressed' where id = any($1)", [
      rest,
    ])
    try {
      const past = await searchShops({
        place: "ghent",
        radiusKm: 15,
        sort: "name",
        pageSize: 12,
        cursor: first.next!,
      })
      expect(past).toMatchObject({ shops: [], total: 12, from: 13, next: null })
    } finally {
      await db.asAdmin("update public.shops set listing_status = 'published' where id = any($1)", [
        rest,
      ])
    }
  })

  it("takes a box as longitude, latitude: Ghent's box lists Ghent and no Liège; swapped, it lists none", async () => {
    const ids = (await page({ bbox: GHENT_BOX })).map((r) => r.id)
    for (const n of [1, 7, 9, 3, 10, 14]) expect(ids, `D${n}`).toContain(D(n))
    expect(ids).not.toContain(D(11))
    expect(ids).not.toContain(D(13))
    expect(await page({ bbox: [51.0, 3.65, 51.1, 3.8] })).toEqual([])
  })

  it("holds a city-level listing in a box only with its place's reference point in it and a quarter of its area in view", async () => {
    // Ghent: 156 km². Around the reference point (3.725, 51.054), a box of about 1.4 × 2.2 km covers 2%.
    const close = (await page({ bbox: [3.715, 51.044, 3.735, 51.064] })).map((r) => r.id)
    expect(close).not.toContain(D(10))
    expect(close).not.toContain(D(14))
    // A box that covers Ghent's own shops but not its reference point holds no city-level listing either.
    const off = (await page({ bbox: [3.6, 50.9, 3.72, 51.04] })).map((r) => r.id)
    expect(off).not.toContain(D(10))
  })

  it("never places a listing in a box by its stored private point", async () => {
    const [before] = await db.asAdmin<{ location: string }>(
      "select location::text from public.shops where id = $1",
      [D(14)],
    )
    await db.asAdmin(
      "update public.shops set location = 'SRID=4326;POINT(4.4025 51.2194)' where id = $1", // Antwerp
      [D(14)],
    )
    try {
      expect((await page({ bbox: [4.2, 51.1, 4.6, 51.35] })).map((r) => r.id)).not.toContain(D(14))
      expect((await page({ bbox: GHENT_BOX })).map((r) => r.id)).toContain(D(14))
    } finally {
      await db.asAdmin("update public.shops set location = $2 where id = $1", [
        D(14),
        before!.location,
      ])
    }
  })
})

// Ticket 13 (FR-007, AM-01, D-035; TEST-SEAMS S1): capability and region filters. OR within a facet, AND across facets;
// in-house only keeps in-house capabilities (and, with none selected, shops with at least one); only active terms
// count; the scope counts apply the same filters, so every count equals what is listed; the order never changes.
describe("Filters (ticket 13)", () => {
  type Filter = {
    processes?: string[]
    products?: string[]
    finishings?: string[]
    regions?: string[]
    inHouse?: boolean
    clientTypes?: string[]
  }
  const filtered = async (place: string, f: Filter, km: number | null = null) =>
    db.asPublic<Ranked>(
      `select * from public.search_shops(place_slug => $1, within_km => $2, processes => $3, products => $4,
         finishings => $5, regions => $6, in_house => $7, client_types => $8)`,
      [
        place,
        km,
        f.processes ?? null,
        f.products ?? null,
        f.finishings ?? null,
        f.regions ?? null,
        f.inHouse ?? false,
        f.clientTypes ?? null,
      ],
    )
  const ids = async (place: string, f: Filter) => (await filtered(place, f)).map((r) => r.id)

  it("Digital OR Offset (sheetfed): the scenario-1 shops in order, city-level D10 after them (S1 scenario 1)", async () => {
    const rows = await filtered("ghent", { processes: ["offset_sheetfed", "digital"] })
    expect(rows.map((r) => r.id).filter((id) => [1, 7, 9, 3, 10].map(D).includes(id))).toEqual(
      [1, 7, 9, 3, 10].map(D),
    )
    expect(rows.every((r) => Number(r.total) === rows.length)).toBe(true)
  })

  it("in-house only: offset excludes outsourced D03; with no capability selected, D10 (unknown) and D03 drop out", async () => {
    const offsetOrDigital = await ids("ghent", {
      processes: ["offset_sheetfed", "digital"],
      inHouse: true,
    })
    expect(offsetOrDigital).toEqual(expect.arrayContaining([1, 7, 9].map(D)))
    expect(offsetOrDigital).not.toContain(D(3))
    expect(offsetOrDigital).not.toContain(D(10))
    const anyInHouse = await ids("ghent", { inHouse: true })
    expect(anyInHouse).not.toContain(D(10))
    expect(anyInHouse).not.toContain(D(3))
    // S1: every result has at least one in-house capability (of an active term).
    const [{ without }] = (await db.asAdmin<{ without: number }>(
      `select count(*)::int as without from unnest($1::uuid[]) as r(shop) where not exists (
         select 1 from public.shop_capabilities c join public.taxonomy_terms t on t.id = c.term_id and t.active
         where c.shop_id = r.shop and c.provision = 'in_house')`,
      [anyInHouse],
    )) as [{ without: number }]
    expect(anyInHouse.length).toBeGreaterThan(0)
    expect(without).toBe(0)
    expect(await ids("ghent", {})).toEqual(expect.arrayContaining([D(3), D(10)])) // both are there without it
  })

  it("Process AND Finishing: a shop must match both facets", async () => {
    const both = await ids("ghent", { processes: ["digital"], finishings: ["foil"] })
    const digital = await ids("ghent", { processes: ["digital"] })
    const foil = await ids("ghent", { finishings: ["foil"] })
    expect(both).toEqual(digital.filter((id) => foil.includes(id)))
    expect(both).toContain(D(1)) // digital in-house and foil outsourced: both reported
    expect(
      await ids("ghent", { processes: ["digital"], finishings: ["foil"], inHouse: true }),
    ).not.toContain(D(1))
  })

  it("counts only active terms: an inactive term filters nothing in", async () => {
    expect(await ids("ghent", { processes: ["risograph"] })).toEqual([]) // D02's risograph is not active yet (D-035)
  })

  it("filters by region from the gazetteer, a region of one country (`BE:Flemish Region`, ticket 03)", async () => {
    const flemish = await ids("", { regions: ["BE:Flemish Region"] })
    expect(flemish).toEqual(expect.arrayContaining([D(1), D(12)]))
    expect(flemish).not.toContain(D(11)) // Liège, Walloon Region
    expect(flemish).not.toContain(D(13)) // Brussels-Capital Region
  })

  it("the scope counts apply the same filters, so each step's count equals what that step lists", async () => {
    const f: Filter = { processes: ["digital"], inHouse: true }
    const counts = await db.asPublic<{ km: number | null; shops: number }>(
      `select * from public.search_scope_counts($1, array[15, 30, 60, null]::integer[], $2, $3, $4, $5, $6)`,
      ["ghent", f.processes, null, null, null, f.inHouse],
    )
    for (const km of [15, 30, 60, null]) {
      const listed = (await filtered("ghent", f, km)).length
      expect(Number(counts.find((c) => c.km === km)!.shops), `step ${km}`).toBe(listed)
    }
  })

  it("filters never reorder: a filtered list is the unfiltered list with shops left out", async () => {
    const all = (await filtered("ghent", {})).map((r) => r.id)
    const some = await ids("ghent", { processes: ["digital"] })
    expect(some).toEqual(all.filter((id) => some.includes(id)))
  })

  // Ticket 62 (FR-007, spec §3 client type; owner ruling 2026-11-29, OWNER-ADR-0012-APPROVAL §13): "Serves the trade
  // (as reported)" keeps the shops that report the client type `trade` (D09 owner reported, D03 imported), ANDed with
  // the other filters. An audience, not a capability: in-house only never reads its provision.
  describe("Serves the trade (ticket 62)", () => {
    const trade = { clientTypes: ["trade"] }

    it("keeps the shops that report serving the trade, in the unfiltered order", async () => {
      expect(await ids("ghent", trade)).toEqual([D(9), D(3)])
      const all = (await filtered("ghent", {})).map((r) => r.id)
      expect(all.filter((id) => [D(9), D(3)].includes(id))).toEqual([D(9), D(3)])
    })

    it("ANDs with the capability facets and with in-house only", async () => {
      expect(await ids("ghent", { ...trade, processes: ["digital"] })).toEqual([D(9)])
      expect(await ids("ghent", { ...trade, processes: ["offset_sheetfed"] })).toEqual([D(3)])
      // D03 does its offset elsewhere: in-house only keeps D09 (digital in-house).
      expect(await ids("ghent", { ...trade, inHouse: true })).toEqual([D(9)])
    })

    it("never counts a client type as an in-house capability, whatever provision its row carries", async () => {
      await db.asAdmin(
        "update public.shop_capabilities set provision = 'in_house' where shop_id = $1 and term_id = 'trade'",
        [D(3)],
      )
      try {
        expect(await ids("ghent", { inHouse: true })).not.toContain(D(3))
        expect(await ids("ghent", { ...trade, inHouse: true })).toEqual([D(9)])
      } finally {
        await db.asAdmin(
          "update public.shop_capabilities set provision = 'unknown' where shop_id = $1 and term_id = 'trade'",
          [D(3)],
        )
      }
    })

    it("Explore offers the switch only while the term is active and a published listing reports it", async () => {
      expect((await getFacetOptions()).trade).toBe(true)
      // Suppressing the last shops that report it withdraws the switch at once: the check is read live (D-078).
      const shops = [D(3), D(9)]
      await db.asAdmin(
        "update public.shops set listing_status = 'suppressed' where id = any($1::uuid[])",
        [shops],
      )
      try {
        expect((await getFacetOptions()).trade).toBe(false)
      } finally {
        await db.asAdmin(
          "update public.shops set listing_status = 'published' where id = any($1::uuid[])",
          [shops],
        )
      }
      expect((await getFacetOptions()).trade).toBe(true)
      const rows = await db.asAdmin(
        "select * from public.shop_capabilities where term_id = 'trade'",
      )
      await db.asAdmin("delete from public.shop_capabilities where term_id = 'trade'")
      try {
        expect((await getFacetOptions()).trade).toBe(false)
      } finally {
        await db.asAdmin(
          `insert into public.shop_capabilities
           select * from jsonb_populate_recordset(null::public.shop_capabilities, $1)`,
          [JSON.stringify(rows)],
        )
      }
      expect(await ids("ghent", trade)).toEqual([D(9), D(3)])
    })

    it("Explore's search lists, counts and widens the same shops, and no card shows a client type", async () => {
      const search = searchFor({ place: "ghent", trade: true }, await getFacetOptions())
      const result = await searchShops(search)
      expect(result.shops.map((s) => s.id)).toEqual([D(9), D(3)])
      expect(result.total).toBe(2)
      for (const shop of result.shops)
        expect(shop.capabilities.map((c) => c.kind)).not.toContain("client_type")
      expect((await scopeSteps("ghent", search)).find((s) => s.scope === 15)!.total).toBe(2)
    })

    it("an inactive client type filters nothing in", async () => {
      await db.asAdmin("update public.taxonomy_terms set active = false where id = 'trade'")
      try {
        expect(await ids("ghent", trade)).toEqual([])
      } finally {
        await db.asAdmin("update public.taxonomy_terms set active = true where id = 'trade'")
      }
    })

    it("the scope counts and a view's city-level notes apply it too, so every count is what is listed", async () => {
      const counts = await db.asPublic<{ km: number | null; shops: number }>(
        `select * from public.search_scope_counts(place_slug => $1, steps_km => array[15, 30, 60, null]::integer[],
           client_types => $2)`,
        ["ghent", trade.clientTypes],
      )
      for (const km of [15, 30, 60, null])
        expect(Number(counts.find((c) => c.km === km)!.shops), `step ${km}`).toBe(
          (await filtered("ghent", trade, km)).length,
        )
      // A 30 km² view around Ghent's reference point leaves out city-level D10 and D14; neither reports the trade.
      const half = Math.sqrt(30) / 2
      const [dLng, dLat] = [half / (111.32 * Math.cos((51.054 * Math.PI) / 180)), half / 111.2]
      const view = [3.725 - dLng, 51.054 - dLat, 3.725 + dLng, 51.054 + dLat]
      const notes = (types: string[] | null) =>
        db.asPublic<{ place: string; shops: number }>(
          "select place, shops from public.search_view_city_level(bbox => $1, client_types => $2)",
          [view, types],
        )
      expect(await notes(null)).toEqual([{ place: "Ghent", shops: 2 }])
      expect(await notes(trade.clientTypes)).toEqual([])
    })
  })
})

// Ticket 20 (FR-005, D-028, ADR-0005 §5; TEST-SEAMS S1 viewport threshold): a view holds a city-level listing only with
// its place's reference point inside and at least a quarter of the place's area in view (Ghent 156 km² → 39 km²); what
// a view leaves out is counted per place, so the page can say so and offer a zoom out.
describe("Results in a view (ticket 20)", () => {
  /** A square view of `km2` around (lng, lat), longitude first. */
  const square = (lng: number, lat: number, km2: number) => {
    const half = Math.sqrt(km2) / 2
    const dLat = half / 111.2
    const dLng = half / (111.32 * Math.cos((lat * Math.PI) / 180))
    return [lng - dLng, lat - dLat, lng + dLng, lat + dLat]
  }
  const inView = async (bbox: number[]) =>
    (
      await db.asPublic<{ id: string }>(
        "select id from public.search_shops(place_slug => '', bbox => $1)",
        [bbox],
      )
    ).map((r) => r.id)
  const leftOut = (bbox: number[]) =>
    db.asPublic<{ place: string; shops: number }>(
      "select place, shops from public.search_view_city_level($1)",
      [bbox],
    )
  const GHENT_REF = [3.725, 51.054] as const

  it("a 50 km² view around Ghent's reference point holds city-level D10 and leaves nothing out", async () => {
    const bbox = square(...GHENT_REF, 50)
    expect(await inView(bbox)).toContain(D(10))
    expect(await leftOut(bbox)).toEqual([])
  })

  it("a 30 km² view leaves D10 and D14 out and counts them for Ghent", async () => {
    const bbox = square(...GHENT_REF, 30)
    const ids = await inView(bbox)
    expect(ids).not.toContain(D(10))
    expect(ids).not.toContain(D(14))
    expect(ids).toContain(D(1)) // exact listings in view stay
    expect(await leftOut(bbox)).toEqual([{ place: "Ghent", shops: 2 }])
  })

  it("a 50 km² view without the reference point holds no city-level Ghent listing and counts none", async () => {
    const bbox = square(GHENT_REF[0] + 0.06, GHENT_REF[1], 50)
    expect(await inView(bbox)).not.toContain(D(10))
    expect(await leftOut(bbox)).toEqual([])
  })

  it("without a place, a view is ordered by distance from its centre (FR-011)", async () => {
    const rows = await db.asPublic<Ranked>(
      "select id, distance_m from public.search_shops(place_slug => '', bbox => $1)",
      [square(...GHENT_REF, 50)],
    )
    const distances = rows.map((r) => r.distance_m!)
    expect(distances.every((d) => d !== null)).toBe(true)
    expect(distances).toEqual([...distances].sort((a, b) => a - b))
  })

  it("perturbation: moving a city-level or hidden listing's private point changes no view (ADR-0005)", async () => {
    // Views around Ghent, one that misses its reference point, and one around Antwerp: where the stored points go.
    const views = [
      square(...GHENT_REF, 50),
      square(...GHENT_REF, 30),
      square(GHENT_REF[0] + 0.06, GHENT_REF[1], 50),
      square(4.4025, 51.2194, 50),
    ]
    const read = () => Promise.all(views.flatMap((bbox) => [inView(bbox), leftOut(bbox)]))
    const before = await read()
    const originals = await db.asAdmin<{ id: string; location: string }>(
      "select id, location from public.shops where id = any($1::uuid[])",
      [[D(10), D(14)]],
    )
    try {
      for (const point of ["POINT(4.4025 51.2194)", "POINT(3.789 51.054)", "POINT(3.725 51.054)"]) {
        await db.asAdmin("update public.shops set location = $2 where id = any($1::uuid[])", [
          [D(10), D(14)],
          `SRID=4326;${point}`,
        ])
        expect(await read(), point).toEqual(before)
      }
    } finally {
      for (const { id, location } of originals)
        await db.asAdmin("update public.shops set location = $2 where id = $1", [id, location])
    }
  })

  it("filters apply to what a view leaves out, as to what it holds", async () => {
    const bbox = square(...GHENT_REF, 30)
    const digital = await db.asPublic<{ place: string; shops: number }>(
      "select place, shops from public.search_view_city_level($1, processes => $2)",
      [bbox, ["digital"]],
    )
    expect(digital).toEqual([{ place: "Ghent", shops: 1 }]) // D10 reports digital, D14 nothing
  })
})

// Ticket 12 (FR-006, FR-011 "with text", TEST-SEAMS S1): a name or alias finds the shop. Exact beats the start of the
// name, which beats the start of one of its words, which beats trigram similarity ≥ 0.3; then distance, name and id, as
// without text. Accents and case fold; wildcards are values. Labelled shops made for this file, removed afterwards.
describe("Text search (ticket 12)", () => {
  const GHENT = "a0000000-0000-4000-8000-000000000001"
  const made: string[] = []
  const shop = async (name: string, at?: [number, number], aliases: string[] = []) => {
    const { rows } = await db.pools.admin.query<{ id: string }>(
      `insert into public.shops (slug, name, aliases, place_id, location, location_precision, listing_status, is_demo)
       values ($1, $2, $3, $4, case when $5::float8 is not null then extensions.st_point($5, $6, 4326)::extensions.geography end,
               $7, 'published', true)
       returning id`,
      [
        `t12-${made.length}-${Date.now()}`,
        name,
        aliases,
        GHENT,
        at?.[0] ?? null,
        at?.[1] ?? null,
        at ? "exact" : "city",
      ],
    )
    made.push(rows[0]!.id)
    return rows[0]!.id
  }
  let ids: Record<string, string> = {}
  const run = (search: Partial<Search>) =>
    searchShops({ radiusKm: null, sort: "relevance", pageSize: 50, ...search })
  const names = async (search: Partial<Search>) => (await run(search)).shops.map((s) => s.name)

  beforeAll(async () => {
    ids = {
      exact: await shop("Atelier Lettera", [3.735, 51.06]),
      prefixFar: await shop("Atelier Lettera Zuid", [3.74, 51.03]),
      prefixNear: await shop("Atelier Lettera Noord", [3.726, 51.055]),
      word: await shop("Drukkerij Atelier Lettera", [3.725, 51.054]),
      trigram: await shop("Ateljee Letera", [3.724, 51.054]),
      twinA: await shop("Atelier Lettera Twin"),
      twinB: await shop("Atelier Lettera Twin"),
      alias: await shop("Studio Noord", undefined, ["Atelier Lettera Archief"]),
    }
  })
  afterAll(async () => {
    await db.asAdmin("delete from public.shops where id = any($1::uuid[])", [made])
  })

  it("exact beats prefix beats word start beats trigram; ties by distance, then name, then id (S1)", async () => {
    const rows = (await run({ place: "ghent", text: "atelier LETTERA" })).shops
    const [a, b] = [ids.twinA!, ids.twinB!].sort()
    expect(rows.map((r) => r.id)).toEqual([
      ids.exact,
      // Prefix: the two exact shops by distance; the city-level twins (same distance, same name) by id; then Studio
      // Noord, found by the start of its alias, city-level too: equal distance, so by its own name.
      ids.prefixNear,
      ids.prefixFar,
      a,
      b,
      ids.alias,
      ids.word,
      ids.trigram,
    ])
    expect(rows.map((r) => r.distanceKm)).toSatisfy((d: (number | null)[]) =>
      d.every((v) => v !== null),
    )
    // Identical across runs.
    expect((await run({ place: "ghent", text: "atelier lettera" })).shops.map((r) => r.id)).toEqual(
      rows.map((r) => r.id),
    )
  })

  it("an exact alias is tier 0: Studio Noord comes first for its former name", async () => {
    const rows = (await run({ place: "ghent", text: "Atelier Lettera Archief" })).shops
    expect(rows[0]!.id).toBe(ids.alias)
  })

  it("finds D11 through its alias Démo Imprimerie, with or without the accent (S1, fixture D11)", async () => {
    for (const text of ["Démo Imprimerie", "demo imprimerie", "DEMO IMPRIMERIE"])
      expect((await run({ text })).shops[0], text).toMatchObject({
        id: D(11),
        name: "Demo Imprimerie 11",
      })
  })

  it("matches a misspelling within the threshold and not one below it", async () => {
    expect(await names({ text: "Demo Drukkerj" })).toEqual(["Demo Drukkerij 12"]) // similarity 0.58
    expect(await names({ text: "Dmeo Drkkrj" })).toEqual([]) // 0.08
    expect(await names({ text: "riso" })).toEqual(["Demo Riso Studio 02"]) // the start of a word
  })

  // D-056 (owner approval of 2026-11-09): fuzzy matching and aliases never imply capabilities.
  it("a name, alias or fuzzy match filters by no capability and changes no label (D-056)", async () => {
    const everyone = (await run({})).shops
    // Fuzzy, word-start and alias matches show a shop with exactly the capabilities and labels a plain list shows.
    for (const text of ["Demo Drukkerj", "riso", "Démo Imprimerie"]) {
      const [found] = (await run({ text })).shops
      expect(found, text).toBeDefined()
      expect(found!.capabilities, text).toEqual(
        everyone.find((s) => s.id === found!.id)!.capabilities,
      )
    }
    // A capability's own name searches names and aliases only: D01, D07, D09 and D10 offer digital printing and none
    // is named for it, so the text finds no shop.
    expect((await run({ terms: { process: ["digital"] } })).total).toBeGreaterThan(1)
    expect(await names({ text: "digital" })).toEqual([])
  })

  it("treats wildcards as values: %, _ and a lone letter match nothing", async () => {
    for (const text of ["%", "%%", "_", "__", "a", "%a%"]) {
      expect((await run({ text })).total, text).toBe(0)
      const rows = await db.asPublic(
        "select id from public.search_shops(place_slug => '', query_text => $1, by_tier => true)",
        [text],
      )
      expect(rows, text).toEqual([])
    }
    expect((await run({ text: "a".repeat(101) })).total).toBe(0)
  })

  it("pages of two concatenate to the whole text list, without a repeat or a gap", async () => {
    for (const search of [
      { text: "lettera", place: "ghent" },
      { text: "print" },
      { text: "print", sort: "name" as const },
      { text: "print", place: "ghent", sort: "distance" as const },
    ]) {
      const all = (await run(search)).shops.map((s) => s.id)
      const seen: string[] = []
      for (let page = await run({ ...search, pageSize: 2 }); ;) {
        seen.push(...page.shops.map((s) => s.id))
        if (!page.next) break
        page = await run({ ...search, pageSize: 2, cursor: page.next })
      }
      expect(seen, JSON.stringify(search)).toEqual(all)
      expect(all.length, JSON.stringify(search)).toBeGreaterThan(1)
    }
  })

  it("orders the page and /api/shops identically, through one module", async () => {
    const read = <T>(fn: (places: Places) => T) =>
      withPlaces(db.pools.public, fn).then((r) => r.value)
    for (const link of [
      "q=print",
      "q=print&place=ghent",
      "q=lettera&place=ghent&sort=name",
      "q=riso&place=ghent&within=all",
      // Text that names a place is the place, on the page and the API alike (S1 `?q=Ghent`; D12 and D13 place aliases).
      "q=Ghent",
      "q=Bruxelles",
      "q=Antwerpen&within=60",
    ]) {
      const params = new URLSearchParams(link)
      const page = searchFor(
        (await read((places) => parseQuery(Object.fromEntries(params), places))).query,
      )
      const api = await read((places) =>
        parseApiQuery(new URLSearchParams(link.replace("within=", "radiusKm=")), places),
      )
      if (!("search" in api)) throw new Error(JSON.stringify(api))
      const ids = (await searchShops(page)).shops.map((s) => s.id)
      expect(ids.length, link).toBeGreaterThan(0)
      expect(
        (await searchShops(api.search)).shops.map((s) => s.id),
        link,
      ).toEqual(ids)
    }
    // `?q=Ghent` is the Ghent search: D01 first, as `?place=ghent`.
    const ghent = await read((places) => parseApiQuery(new URLSearchParams("q=Ghent"), places))
    expect(ghent).toMatchObject({ search: { place: "ghent", text: undefined } })
  })

  it("the scope counts and a view's city-level notes take the text too", async () => {
    const search = searchFor({ q: "print" })
    const steps = await scopeSteps("ghent", search)
    for (const { scope, total } of steps)
      expect(total, String(scope)).toBe(
        (await searchShops({ ...search, place: "ghent", radiusKm: scope === "all" ? null : scope }))
          .total,
      )
    // A 30 km² view around Ghent's centre leaves out D10 (Demo Quick Print 10) and D14 (Demo Home Studio 14); with the
    // text "print" it counts D10 only.
    const view: [number, number, number, number] = [3.685, 51.03, 3.765, 51.0785]
    expect(await viewCityLevel({ ...search, bbox: view })).toEqual([
      expect.objectContaining({ slug: "ghent", shops: 1 }),
    ])
  })
})

// Ticket 64, gap test G3 (docs/05 viewport DoS; hand-off H2): the public pool cancels any statement after 2 seconds,
// so a slow query cannot hold a connection; the pool still answers afterwards.
describe("the public pool's statement timeout (G3)", () => {
  it("cancels a 3-second statement within about 2.5 seconds, and the search still answers", async () => {
    const { publicDb } = await import("../../lib/db/pool")
    const started = performance.now()
    // The client also gives up at 2 s (query_timeout), and that alone would leave the server sleeping: the statement
    // must be gone from the server as well, which only its statement_timeout does.
    await expect(publicDb().query("select pg_sleep(3) /* g3 */")).rejects.toThrow(
      /statement timeout|Query read timeout/,
    )
    expect(performance.now() - started).toBeLessThan(2_600)
    await new Promise((resolve) => setTimeout(resolve, 300))
    const running = await db.asAdmin<{ n: number }>(
      `select count(*)::int as n from pg_stat_activity
       where state = 'active' and query like '%pg_sleep(3) /* g3 */%' and pid <> pg_backend_pid()`,
    )
    expect(running[0]!.n).toBe(0)
    const after = await searchShops({ place: "ghent", radiusKm: 15, sort: "name", pageSize: 3 })
    expect(after.shops.length).toBeGreaterThan(0)
  })
})
