import "server-only"

import { cacheLife, cacheTag } from "next/cache"

import { publicDb } from "@/lib/db/pool"
import type { Capability } from "@/lib/capabilities"
import { CLIENT_TYPE } from "@/lib/client-types"
import type { Enum } from "@/lib/db/types"
import { readGazetteer } from "@/lib/gazetteer"
import type { PlaceNames } from "@/lib/places"
import { toShopCapability, type CapabilityRow, type ShopCapability } from "@/lib/shops/profile"

import { orderOf, SCOPES, type Cursor, type Scope, type Search } from "./query"

// The Explore search (ticket 08, TEST-SEAMS S1), shared by the list, the map and /api/shops (ticket 15). The order and
// the pages come from the database's `search_shops` (ADR-0005: ranking distance, then normalised name, then id; a page
// continues after the last row of the one before); this module only adds what the cards show, from the public
// projections. It never reorders, so no claim, media, completeness or commercial field can affect the order (FR-011,
// FR-032).

export type Precision = Enum<"location_precision">
export type ShopResult = {
  id: string
  slug: string
  name: string
  place: string
  postalCode: string | null
  precision: Precision
  website: string | null
  isDemo: boolean
  /** The land area of the shop's place (gazetteer), for the map's 25% rule on city-level markers (ADR-0005 §5). */
  placeKm2: number | null
  /** The ranking distance from the searched place, in km; null without a place. Shown as ranked (ADR-0005 §4). */
  distanceKm: number | null
  /**
   * Up to three capabilities (COMPONENT-STATES §3 directory card): the ones the search filters by first, so a card
   * always shows what it was found for and with which provision; then the taxonomy's order. Never a client type: who a
   * shop works for is not a capability and has no provision (ticket 62, owner ruling 2026-11-29).
   */
  capabilities: ShopCapability[]
  /**
   * Where the map draws this result (ticket 11, ADR-0005): the published point of an exact listing, the place's public
   * reference point for a city-level one, null for a hidden one. Decided in the database, never from a stored point.
   */
  marker: { lng: number; lat: number } | null
}
/**
 * One page of results (at most 50, FR-046) and how many match in the whole scope. `from` is the first row's position
 * in the full list; `next` continues after this page, or is null on the last one.
 */
export type SearchResult = {
  shops: ShopResult[]
  total: number
  from: number
  next: Cursor | null
  demo: boolean
}

const CARD_CAPABILITIES = 3

/** Every place the search understands, for parsing a query (FR-054). Changes only with a gazetteer sync. */
export async function getGazetteer(): Promise<PlaceNames[]> {
  "use cache"
  cacheLife("days")
  cacheTag("places")
  const places = await readGazetteer(publicDb())
  if (!places) throw new Error("Gazetteer query failed")
  return places
}

/** A place's public reference point (the gazetteer's), for marking it on the static plate (ticket 90). */
export async function placePoint(slug: string): Promise<{ lng: number; lat: number } | null> {
  "use cache"
  cacheLife("days")
  cacheTag("places")
  const { rows } = await publicDb().query<{ lng: number; lat: number }>(
    "select lng, lat from public.place_point($1)",
    [slug],
  )
  return rows[0] ?? null
}

/**
 * What every search function narrows by: term ids per facet, region names, in-house only (ticket 13), the text
 * (ticket 12), which keeps only the shops whose name or an alias matches, and client types (ticket 62).
 */
const searchArgs = (search: Search) => [
  search.terms?.process ?? null,
  search.terms?.product ?? null,
  search.terms?.finishing ?? null,
  search.regions ?? null,
  search.inHouse ?? false,
  search.text ?? null,
  search.clientTypes ?? null,
]

/**
 * How many shops each scope reaches from a place (ticket 89, D-045), under the search's filters (ticket 13), so
 * Explore can offer the next step that adds some.
 * Not cached, for the same reason as the search.
 */
export async function scopeSteps(
  place: string,
  search: Search,
): Promise<{ scope: Scope; total: number }[]> {
  const km = (s: Scope) => (s === "all" ? null : s)
  try {
    const { rows } = await publicDb().query<{ km: number | null; shops: number }>(
      `select km, shops from public.search_scope_counts(place_slug => $1, steps_km => $2::integer[],
         processes => $3, products => $4, finishings => $5, regions => $6, in_house => $7, query_text => $8,
         client_types => $9)`,
      [place, SCOPES.map(km), ...searchArgs(search)],
    )
    return SCOPES.map((s) => ({
      scope: s,
      total: Number(rows.find((r) => r.km === km(s))?.shops ?? 0),
    }))
  } catch (error) {
    throw new Error(`Scope counts failed: ${error instanceof Error ? error.message : error}`)
  }
}

/**
 * One page of published shops, in ranking order. Never cached: a suppressed listing must leave the list at once
 * (FR-048), and a per-instance cache would keep it on the instances the change did not reach (ADR-0007, 2026-11-07).
 */
export async function searchShops(search: Search): Promise<SearchResult> {
  const db = publicDb()
  type Listed = {
    id: string
    slug: string
    name: string
    place_name: string
    postal_code: string | null
    location_precision: Precision
    website: string | null
    is_demo: boolean
    place_km2: number | null
  }
  type Ranked = {
    id: string
    tier: number | null
    distance_m: number | null
    name_key: string
    total: number
    remaining: number
    marker_lng: number | null
    marker_lat: number | null
  }
  const by = orderOf(search.sort, search.text)
  // A cursor from another order cannot continue this one, so it starts over (the URL parser drops it already).
  const after = search.cursor?.by === by ? search.cursor : undefined
  const from = (after?.at ?? 0) + 1
  let ranked: Ranked[]
  let shops: Listed[]
  const byShop = new Map<string, ShopCapability[]>()
  const page = (keys: Cursor | undefined, limit: number) =>
    db.query<Ranked>(
      `select * from public.search_shops(place_slug => $1, result_limit => $2, within_km => $3, by_name => $4,
         after_distance_m => $5, after_name_key => $6, after_id => $7, bbox => $8, processes => $9,
         products => $10, finishings => $11, regions => $12, in_house => $13, query_text => $14,
         client_types => $15, by_tier => $16, after_tier => $17)`,
      [
        search.place ?? "", // no slug matches "", so without a place the order is by name alone
        limit,
        search.place ? search.radiusKm : null,
        by === "name",
        keys?.distanceM ?? null,
        keys?.nameKey ?? null,
        keys?.id ?? null,
        search.bbox ?? null,
        ...searchArgs(search),
        by === "relevance",
        keys?.tier ?? null,
      ],
    )
  try {
    ranked = (await page(after, search.pageSize)).rows
    const ids = ranked.map((r) => r.id)
    if (!ids.length) {
      // Past the end (the rest was suppressed, or a stale link): the scope still has its total.
      const total = after ? Number((await page(undefined, 1)).rows[0]?.total ?? 0) : 0
      return { shops: [], total, from, next: null, demo: false }
    }
    shops = (
      await db.query<Listed>(
        `select s.id, s.slug, s.name, s.place_name, s.postal_code, s.location_precision, s.website, s.is_demo,
                (select p.land_area_km2 from public.places p where p.slug = s.place_slug) as place_km2
         from public.public_shops s where s.id = any($1::uuid[])`,
        [ids],
      )
    ).rows
    const capabilities = await db.query<CapabilityRow & { shop_id: string }>(
      `select shop_id, term_id, label, kind, provision, evidence_level, confirmed_at, source_name
       from public.public_shop_capabilities where shop_id = any($1::uuid[]) and kind <> $3
       order by shop_id, term_id = any($2::text[]) desc, kind, sort`,
      [ids, Object.values(search.terms ?? {}).flat(), CLIENT_TYPE],
    )
    for (const row of capabilities.rows) {
      const list = byShop.get(row.shop_id) ?? []
      if (list.length < CARD_CAPABILITIES) list.push(toShopCapability(row))
      byShop.set(row.shop_id, list)
    }
  } catch (error) {
    throw new Error(`Search failed: ${error instanceof Error ? error.message : error}`)
  }

  const details = new Map(shops.map((s) => [s.id, s]))
  const results = ranked.flatMap(
    ({ id, distance_m: meters, marker_lng, marker_lat }): ShopResult[] => {
      const shop = details.get(id)
      // A listing unpublished between the two reads is left out rather than shown half.
      if (!shop) return []
      return [
        {
          id,
          slug: shop.slug,
          name: shop.name,
          place: shop.place_name,
          postalCode: shop.postal_code,
          precision: shop.location_precision,
          website: shop.website,
          isDemo: shop.is_demo,
          placeKm2: shop.place_km2 === null ? null : Number(shop.place_km2),
          distanceKm: meters === null ? null : meters / 1000,
          capabilities: byShop.get(id) ?? [],
          marker:
            marker_lng === null || marker_lat === null
              ? null
              : { lng: marker_lng, lat: marker_lat },
        },
      ]
    },
  )
  const last = ranked.at(-1)!
  return {
    shops: results,
    total: Number(ranked[0]!.total),
    from,
    // The next page starts after the last row this one read, shown or not, so none is read twice.
    next:
      Number(ranked[0]!.remaining) > ranked.length
        ? {
            by,
            tier: by === "relevance" ? last.tier : null,
            distanceM: by === "name" ? null : last.distance_m,
            nameKey: last.name_key,
            id: last.id,
            at: from + ranked.length - 1,
          }
        : null,
    demo: results.some((s) => s.isDemo),
  }
}

/** A place whose city-level listings a view leaves out under the 25% rule (ADR-0005 §5), and how many. */
export type LeftOut = { slug: string; place: string; landAreaKm2: number; shops: number }

/**
 * What a view leaves out, per place (ticket 20, D-028): city-level and hidden listings whose place's reference point is
 * in view but whose place is less than a quarter in view, under the search's filters. Not cached, like the search.
 */
export async function viewCityLevel(search: Search): Promise<LeftOut[]> {
  if (!search.bbox) return []
  try {
    const { rows } = await publicDb().query<{
      slug: string
      place: string
      land_area_km2: number
      shops: number
    }>(
      `select slug, place, land_area_km2, shops from public.search_view_city_level(bbox => $1, processes => $2,
         products => $3, finishings => $4, regions => $5, in_house => $6, query_text => $7, client_types => $8)`,
      [search.bbox, ...searchArgs(search)],
    )
    return rows.map((r) => ({
      slug: r.slug,
      place: r.place,
      landAreaKm2: Number(r.land_area_km2),
      shops: Number(r.shops),
    }))
  } catch (error) {
    throw new Error(`View counts failed: ${error instanceof Error ? error.message : error}`)
  }
}

/** A place page's list: its own published shops, ranked as Explore ranks them. Its preview counts the same (ticket 42). */
export const placeShops = (slug: string) =>
  searchShops({ place: slug, radiusKm: 0, sort: "relevance", pageSize: 50 })

/** A capability page's list: the published shops that list the term, by name (FR-011). Its preview counts the same. */
export const capabilityShops = (term: Capability) =>
  searchShops({
    radiusKm: null,
    sort: "relevance",
    pageSize: 50,
    terms: { [term.kind]: [term.id] },
  })

/**
 * How many of a place's published shops report offset (sheetfed) or digital printing in-house: the approved city
 * preview's second figure (ticket 42). From the public projections, over the same published shops as the city page,
 * counting only an in-house provision the shop declared or an editor checked (owner 2026-11-18: "report", never
 * upgraded; one imported from a third-party source is not the shop reporting). null when neither term is active (the
 * figure is then left out, never shown as 0).
 */
export async function placeInHouseCount(slug: string): Promise<number | null> {
  const PROCESSES = ["offset_sheetfed", "digital"]
  const { rows } = await publicDb().query<{ active: number; n: number }>(
    `select (select count(*)::int from public.taxonomy_terms where id = any($2) and active) as active,
            (select count(distinct c.shop_id)::int from public.public_shop_capabilities c
               join public.public_shops s on s.id = c.shop_id
              where s.place_slug = $1 and c.term_id = any($2) and c.provision = 'in_house'
                and c.evidence_level in ('owner_declared', 'editor_verified')) as n`,
    [slug, PROCESSES],
  )
  return rows[0]?.active ? rows[0].n : null
}

/** The public positions of a list's shops, for a preview's plate (an exact listing's point, a city-level one's place). */
export const plateMarkers = (shops: ShopResult[]) =>
  shops.flatMap((s) => (s.marker ? [{ ...s.marker, approximate: s.precision !== "exact" }] : []))
