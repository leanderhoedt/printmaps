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
  /** A city-level marker's place, in km²: it shows only while a quarter of the place is in view (ADR-0005 §5). */
  placeKm2: number | null
  website: string | null
  /** The first two capability labels, in the taxonomy's order (the popover, COMPONENT-STATES §3). */
  capabilities: string[]
}

/** `first` is the list position of the first shop: a later page goes on numbering where the one before stopped. */
export function mapShops(shops: ShopResult[], first = 1): MapShop[] {
  return shops.flatMap((shop, i) =>
    shop.marker
      ? [
          {
            id: shop.id,
            slug: shop.slug,
            name: shop.name,
            place: shop.place,
            position: first + i,
            lng: shop.marker.lng,
            lat: shop.marker.lat,
            approximate: shop.precision !== "exact",
            placeKm2: shop.precision === "exact" ? null : shop.placeKm2,
            website: safeExternalUrl(shop.website),
            capabilities: shop.capabilities.slice(0, 2).map((c) => c.label),
          },
        ]
      : [],
  )
}
