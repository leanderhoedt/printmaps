import type { ShopResult } from "@/lib/discovery/search"
import { safeExternalUrl } from "@/lib/external-link"

/**
 * One map marker (ticket 11): a result with a public position, numbered as the list numbers it (S5). The position was
 * decided by the database (ADR-0005): an exact listing's published point or a city-level listing's place reference
 * point; `approximate` draws the dashed city-level label. Only what the marker and its popover show.
 */
export type MapShop = {
  id: string
  slug: string
  name: string
  place: string
  position: number
  lng: number
  lat: number
  approximate: boolean
  website: string | null
}

export function mapShops(shops: ShopResult[]): MapShop[] {
  return shops.flatMap((shop, i) =>
    shop.marker
      ? [
          {
            id: shop.id,
            slug: shop.slug,
            name: shop.name,
            place: shop.place,
            position: i + 1,
            lng: shop.marker.lng,
            lat: shop.marker.lat,
            approximate: shop.precision !== "exact",
            website: safeExternalUrl(shop.website),
          },
        ]
      : [],
  )
}
