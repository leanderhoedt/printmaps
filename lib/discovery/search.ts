import "server-only"

import { cacheLife, cacheTag } from "next/cache"

import { publicDb } from "@/lib/db/pool"
import type { Enum } from "@/lib/db/types"
import { readGazetteer } from "@/lib/gazetteer"
import type { PlaceNames } from "@/lib/places"
import { toShopCapability, type CapabilityRow, type ShopCapability } from "@/lib/shops/profile"

import { DEFAULT_SCOPE, SCOPES, type DiscoveryQuery, type Scope } from "./query"

// The Explore search (ticket 08, TEST-SEAMS S1). The order comes from the database's `search_shops` (ADR-0005: ranking
// distance, then normalised name, then id); this module only adds what the cards show, from the public projections.
// It never reorders, so no claim, media, completeness or commercial field can affect the order (FR-011, FR-032).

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
  /** The ranking distance from the searched place, in km; null without a place. Shown as ranked (ADR-0005 §4). */
  distanceKm: number | null
  /** Up to three capabilities, in the taxonomy's order (COMPONENT-STATES §3 directory card). */
  capabilities: ShopCapability[]
  /**
   * Where the map draws this result (ticket 11, ADR-0005): the published point of an exact listing, the place's public
   * reference point for a city-level one, null for a hidden one. Decided in the database, never from a stored point.
   */
  marker: { lng: number; lat: number } | null
}
/**
 * The first page of results (at most 50, FR-046) and how many match in the scope. A place search also says how many
 * shops each scope reaches (ticket 89, D-045), so Explore can offer the next step that adds some; a search without a
 * place has no scope (`scope` and `steps` null).
 */
export type SearchResult = {
  shops: ShopResult[]
  total: number
  scope: Scope | null
  steps: { scope: Scope; total: number }[] | null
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

/**
 * Published shops for a query, in ranking order. Not cached: a suppressed listing must leave the list at once
 * (FR-048), and nothing invalidates a cached list until the publishing service lands (ticket 25).
 */
export async function searchShops(query: DiscoveryQuery): Promise<SearchResult> {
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
  }
  type Ranked = {
    id: string
    distance_m: number | null
    total: number
    marker_lng: number | null
    marker_lat: number | null
  }
  const scope = query.place ? (query.within ?? DEFAULT_SCOPE) : null
  const km = (s: Scope) => (s === "all" ? null : s)
  let ranked: Ranked[]
  let steps: SearchResult["steps"] = null
  let shops: Listed[]
  const byShop = new Map<string, ShopCapability[]>()
  try {
    const [list, counts] = await Promise.all([
      db.query<Ranked>("select * from public.search_shops($1, 50, $2)", [
        query.place ?? "", // no slug matches "", so without a place the order is by name alone
        scope === null ? null : km(scope),
      ]),
      query.place
        ? db.query<{ km: number | null; shops: number }>(
            "select km, shops from public.search_scope_counts($1, $2::integer[])",
            [query.place, SCOPES.map(km)],
          )
        : null,
    ])
    ranked = list.rows
    if (counts)
      steps = SCOPES.map((s) => ({
        scope: s,
        total: counts.rows.find((r) => r.km === km(s))?.shops ?? 0,
      }))
    const ids = ranked.map((r) => r.id)
    if (!ids.length) return { shops: [], total: 0, scope, steps, demo: false }
    shops = (
      await db.query<Listed>(
        `select id, slug, name, place_name, postal_code, location_precision, website, is_demo
         from public.public_shops where id = any($1::uuid[])`,
        [ids],
      )
    ).rows
    const capabilities = await db.query<CapabilityRow & { shop_id: string }>(
      `select shop_id, term_id, label, kind, provision, evidence_level, confirmed_at, source_name
       from public.public_shop_capabilities where shop_id = any($1::uuid[]) order by shop_id, kind, sort`,
      [ids],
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
  return {
    shops: results,
    total: ranked[0]!.total,
    scope,
    steps,
    demo: results.some((s) => s.isDemo),
  }
}
