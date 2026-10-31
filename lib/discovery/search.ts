import "server-only"

import { cacheLife, cacheTag } from "next/cache"

import { publicDb } from "@/lib/db/public-client"
import type { Database } from "@/lib/db/types"
import { readGazetteer } from "@/lib/gazetteer"
import type { PlaceNames } from "@/lib/places"
import { toShopCapability, type ShopCapability } from "@/lib/shops/profile"

import type { DiscoveryQuery } from "./query"

// The Explore search (ticket 08, TEST-SEAMS S1). The order comes from the database's `search_shops` (ADR-0005: ranking
// distance, then normalised name, then id); this module only adds what the cards show, from the public projections.
// It never reorders, so no claim, media, completeness or commercial field can affect the order (FR-011, FR-032).

export type Precision = Database["public"]["Enums"]["location_precision"]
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
}
/** The first page of results (at most 50, FR-046) and how many match in all. */
export type SearchResult = { shops: ShopResult[]; total: number; demo: boolean }

const CARD_CAPABILITIES = 3
const ROWS = 1000 // the API returns at most 1000 rows at a time (supabase/config.toml max_rows)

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
  // No slug matches "", so without a place the order is by name alone.
  const { data: ranked, error } = await db.rpc("search_shops", { place_slug: query.place ?? "" })
  if (error) throw new Error(`Search failed: ${error.message}`)
  const ids = ranked.map((r) => r.id)
  if (!ids.length) return { shops: [], total: 0, demo: false }

  const shops = await db
    .from("public_shops")
    .select("id, slug, name, place_name, postal_code, location_precision, website, is_demo")
    .in("id", ids)
  if (shops.error) throw new Error(`Shop query failed: ${shops.error.message}`)
  const byShop = new Map<string, ShopCapability[]>()
  for (let from = 0; ; from += ROWS) {
    const { data, error: capError } = await db
      .from("public_shop_capabilities")
      .select("shop_id, term_id, label, kind, provision, evidence_level, confirmed_at, source_name")
      .in("shop_id", ids)
      .order("shop_id")
      .order("kind")
      .order("sort")
      .range(from, from + ROWS - 1)
    if (capError) throw new Error(`Capability query failed: ${capError.message}`)
    for (const row of data) {
      const list = byShop.get(row.shop_id!) ?? []
      if (list.length < CARD_CAPABILITIES) list.push(toShopCapability(row))
      byShop.set(row.shop_id!, list)
    }
    if (data.length < ROWS) break
  }

  const details = new Map(shops.data.map((s) => [s.id, s]))
  const results = ranked.flatMap(({ id, distance_m }): ShopResult[] => {
    const shop = details.get(id)
    // A listing unpublished between the two reads is left out rather than shown half.
    if (!shop?.slug || !shop.name || !shop.place_name || !shop.location_precision) return []
    // The generated type says number, but the distance is null without a place.
    const meters = distance_m as number | null
    return [
      {
        id,
        slug: shop.slug,
        name: shop.name,
        place: shop.place_name,
        postalCode: shop.postal_code,
        precision: shop.location_precision,
        website: shop.website,
        isDemo: shop.is_demo === true,
        distanceKm: meters === null ? null : meters / 1000,
        capabilities: byShop.get(id) ?? [],
      },
    ]
  })
  return { shops: results, total: ranked[0]!.total, demo: results.some((s) => s.isDemo) }
}
