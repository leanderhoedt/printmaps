import { NextResponse, type NextRequest } from "next/server"

import { parseApiQuery } from "@/lib/discovery/api-query"
import { encodeCursor, readBox } from "@/lib/discovery/query"
import { getFacetOptions } from "@/lib/discovery/facets"
import { searchShops, viewCityLevel, type ShopResult } from "@/lib/discovery/search"
import { publicDb } from "@/lib/db/pool"
import { withPlaces } from "@/lib/gazetteer"
import { safeExternalUrl } from "@/lib/external-link"
import { report } from "@/lib/monitoring"

/*
 * Ticket 15 (FR-046, docs/03 "Search semantics / API", TEST-SEAMS S1): GET /api/shops, the same search as the Explore
 * list and map. The parameters and their limits live with the Explore query (`parseApiQuery`); an issue is a 400 that
 * names the parameter. The answer holds published listings only, with the card's public fields only: no stored point
 * ever (ADR-0005); a marker is the public point the map draws. Never cached (`no-store`): a suppressed listing leaves at
 * once on every instance (FR-048, ADR-0007 amendment of 2026-11-07). A database failure is a 503 that says nothing more.
 */
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store", ...headers } })

export async function GET(request: NextRequest) {
  // Read before the try: reading the query is what tells Next.js this route cannot be prerendered.
  const params = new URLSearchParams(request.nextUrl.search)
  try {
    const facets = await getFacetOptions()
    // A bare postal code resolves in the country of the view's centre (ticket 03).
    const view = readBox(params.get("bbox") ?? "")
    const { value: parsed } = await withPlaces(
      publicDb(),
      (places) => parseApiQuery(params, places, facets),
      view,
    )
    if ("issues" in parsed) return json({ error: "invalid_request", issues: parsed.issues }, 400)
    const { search } = parsed
    const [{ shops, total, next }, leftOut] = await Promise.all([
      searchShops(search),
      viewCityLevel(search),
    ])
    return json({
      items: shops.map(publicItem),
      total,
      nextCursor: next ? encodeCursor(next) : null,
      place: search.place ?? null,
      radiusKm: search.radiusKm,
      // Ticket 20 (ADR-0005 §5, TEST-SEAMS S1): with a box, the city-level listings it leaves out, per place.
      ...(search.bbox && {
        cityLevelOutside: leftOut.map((p) => ({ place: p.slug, count: p.shops })),
      }),
    })
  } catch (error) {
    report({
      event: "search_failed",
      route: "api_shops",
      error,
    })
    return json({ error: "unavailable" }, 503, { "retry-after": "60" })
  }
}

/** What one listing shows through the API: the card's public fields, never more. */
function publicItem(shop: ShopResult) {
  return {
    id: shop.id,
    slug: shop.slug,
    url: `/shops/${shop.slug}`,
    name: shop.name,
    place: shop.place,
    postalCode: shop.postalCode,
    precision: shop.precision,
    distanceKm: shop.distanceKm,
    marker: shop.marker,
    website: safeExternalUrl(shop.website),
    isDemo: shop.isDemo,
  }
}
