import "server-only"

import { cache } from "react"

import { publicDb } from "@/lib/db/pool"
import type { Enum } from "@/lib/db/types"
import { isClientType } from "@/lib/client-types"

import type { CapabilityEvidence, Provision } from "./capability-labels"

/** A row of the public_shops projection (db/migrations/0001_baseline.sql). */
type PublicShopRow = {
  id: string
  slug: string
  name: string
  place_name: string
  place_slug: string
  country: string
  postal_code: string | null
  location_precision: Enum<"location_precision">
  website: string | null
  public_email: string | null
  public_phone: string | null
  description: string | null
  claim_status: Enum<"claim_status">
  claimed_at: string | null
  last_checked_at: string | null
  last_owner_update_at: string | null
  owner_confirmed_at: string | null
  is_demo: boolean
  catalogue_number: number
}

export type ShopCapability = CapabilityEvidence & {
  id: string
  label: string
  provision: Provision
  kind: Enum<"taxonomy_kind">
}

/** An approved image the profile may show (ticket 54, public_shop_media): its derivatives, alt text and credit. */
export type ShopMedia = {
  id: string
  kind: Enum<"media_kind">
  key: string
  width: number
  height: number
  alt: string
  /** The credit line as given, or else the rights holder (shown as a copyright line). */
  credit: string | null
  holder: string | null
}

export type ShopProfile = {
  id: string
  slug: string
  name: string
  catalogueNumber: number
  place: string
  placeSlug: string
  country: string
  /** The place's region, and how the country writes an address line (`countries.address_format`, ticket 12). */
  region: string | null
  addressFormat: string
  postalCode: string | null
  precision: Enum<"location_precision">
  website: string | null
  publicEmail: string | null
  publicPhone: string | null
  description: string | null
  claimStatus: Enum<"claim_status">
  claimedAt: string | null
  lastCheckedAt: string | null
  lastOwnerUpdateAt: string | null
  /** The owner confirmed the details are current (D-058): not an edit, not a check. */
  ownerConfirmedAt: string | null
  isDemo: boolean
  /** Processes, products and finishing: what the shop makes, each with its provision and evidence. */
  capabilities: ShopCapability[]
  /**
   * Who the shop accepts work from (spec §3 client type, ticket 62), with its evidence: never a capability, so it is
   * never shown with a provision or counted where capabilities are (owner ruling 2026-11-29).
   */
  clientTypes: ShopCapability[]
  /**
   * Where the mini-map puts the marker (ticket 21, shop_marker): an exact listing's published point, a city-level
   * listing's town reference point, none for a hidden one. Never a stored point.
   */
  marker: { lng: number; lat: number } | null
  /** The town's area, for a city-level marker's visibility rule (ADR-0005 §5). */
  placeKm2: number | null
}

export type CapabilityRow = {
  term_id: string
  label: string
  kind: Enum<"taxonomy_kind">
  provision: Enum<"provision">
  evidence_level: Enum<"evidence_level">
  confirmed_at: string
  source_name: string | null
}

/** A public capability row as the UI reads it. Rows come from a view, so they are validated rather than cast. */
export function toShopCapability(r: CapabilityRow): ShopCapability {
  if (!r.term_id || !r.label || !r.kind || !r.provision || !r.evidence_level || !r.confirmed_at)
    throw new Error("Incomplete public_shop_capabilities row")
  return {
    id: r.term_id,
    label: r.label,
    kind: r.kind,
    provision: r.provision,
    evidenceLevel: r.evidence_level,
    confirmedAt: r.confirmed_at,
    sourceName: r.source_name,
  }
}

/**
 * The public profile of a published shop, or null. Reads only the published projections, so unknown, unpublished and
 * suppressed slugs all return null and look the same to visitors (FR-019).
 *
 * Read on every request, never from `"use cache"` (ticket 102, D-078, ADR-0007 amendment of 2026-11-19: that store is
 * per server process and Next.js 16.4.5 checks it against tag expirations on another clock, so a change could be
 * missed). React's `cache` shares one read between a page and its metadata.
 */
export const getPublishedShop = cache(async function getPublishedShop(
  slug: string,
): Promise<ShopProfile | null> {
  const db = publicDb()
  let shop: PublicShopRow | undefined
  let rows: CapabilityRow[]
  let marker: ShopProfile["marker"]
  let place: { km2: number | null; region: string | null; address_format: string } | undefined
  try {
    ;[shop] = (
      await db.query<PublicShopRow>("select * from public.public_shops where slug = $1", [slug])
    ).rows
    if (!shop) return null
    // Processes, products, finishing, client types (the enum's order), then the taxonomy's own sort order.
    rows = (
      await db.query<CapabilityRow>(
        `select term_id, label, kind, provision, evidence_level, confirmed_at, source_name
         from public.public_shop_capabilities where shop_id = $1 order by kind, sort`,
        [shop.id],
      )
    ).rows
    ;[marker = null] = (
      await db.query<{ lng: number; lat: number }>("select lng, lat from public.shop_marker($1)", [
        shop.id,
      ])
    ).rows
    ;[place] = (
      await db.query<NonNullable<typeof place>>(
        `select p.land_area_km2 as km2, p.region, c.address_format
         from public.places p join public.countries c on c.code = p.country where p.slug = $1`,
        [shop.place_slug],
      )
    ).rows
  } catch (error) {
    throw new Error(`Shop profile query failed: ${error instanceof Error ? error.message : error}`)
  }
  // View columns can be null in principle; validate rather than cast (docs/03: validated explicit types).
  if (
    !shop.id ||
    !shop.slug ||
    !shop.name ||
    !shop.place_name ||
    !shop.place_slug ||
    !shop.country ||
    !place ||
    !shop.catalogue_number ||
    !shop.location_precision ||
    !shop.claim_status
  )
    throw new Error("Incomplete public_shops row")
  const capabilitiesAndClientTypes = rows.map(toShopCapability)

  return {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    catalogueNumber: shop.catalogue_number,
    place: shop.place_name,
    placeSlug: shop.place_slug,
    country: shop.country,
    region: place.region,
    addressFormat: place.address_format,
    postalCode: shop.postal_code,
    precision: shop.location_precision,
    website: shop.website,
    publicEmail: shop.public_email,
    publicPhone: shop.public_phone,
    description: shop.description,
    claimStatus: shop.claim_status,
    claimedAt: shop.claimed_at,
    lastCheckedAt: shop.last_checked_at,
    lastOwnerUpdateAt: shop.last_owner_update_at,
    ownerConfirmedAt: shop.owner_confirmed_at,
    isDemo: shop.is_demo === true,
    capabilities: capabilitiesAndClientTypes.filter((c) => !isClientType(c)),
    clientTypes: capabilitiesAndClientTypes.filter(isClientType),
    marker,
    placeKm2: place.km2,
  }
})

/**
 * Ticket 54 and ADR-0011 (owner, 2026-11-15: a takedown must take effect at once): the images a profile may show, read
 * on every request and never from the page cache, so a withdrawn or taken-down image leaves every server's pages with
 * its credit at once. The database applies the rights and erasure rules (migration 0039).
 */
export async function getProfileMedia(shopId: string): Promise<ShopMedia[]> {
  try {
    return (
      await publicDb().query<ShopMedia>(
        `select id, kind, object_key as key, width, height, alt_text as alt, credit, holder
         from public.public_shop_media($1)`,
        [shopId],
      )
    ).rows
  } catch (error) {
    throw new Error(`Profile media query failed: ${error instanceof Error ? error.message : error}`)
  }
}
