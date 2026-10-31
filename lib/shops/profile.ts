import "server-only"

import { cacheLife, cacheTag } from "next/cache"

import { publicDb } from "@/lib/db/public-client"
import type { Database } from "@/lib/db/types"

import { SHOPS_LIST_TAG, shopSlugTag, shopTag } from "./cache-tags"
import type { CapabilityEvidence, Provision } from "./capability-labels"

export type ShopCapability = CapabilityEvidence & {
  id: string
  label: string
  provision: Provision
}

export type ShopProfile = {
  id: string
  slug: string
  name: string
  place: string
  postalCode: string | null
  website: string | null
  publicEmail: string | null
  publicPhone: string | null
  description: string | null
  capabilities: ShopCapability[]
}

type CapabilityRow = Pick<
  Database["public"]["Views"]["public_shop_capabilities"]["Row"],
  "term_id" | "label" | "provision" | "evidence_level" | "confirmed_at" | "source_name"
>

/** A public capability row as the UI reads it. View columns are typed as nullable; validate rather than cast. */
export function toShopCapability(r: CapabilityRow): ShopCapability {
  if (!r.term_id || !r.label || !r.provision || !r.evidence_level || !r.confirmed_at)
    throw new Error("Incomplete public_shop_capabilities row")
  return {
    id: r.term_id,
    label: r.label,
    provision: r.provision,
    evidenceLevel: r.evidence_level,
    confirmedAt: r.confirmed_at,
    sourceName: r.source_name,
  }
}

/**
 * The public profile of a published shop, or null. Reads only the published projections, so unknown, unpublished and
 * suppressed slugs all return null and look the same to visitors (FR-019). Cached per slug and per shop; the publishing
 * service invalidates these tags (ticket 25, FR-048).
 */
export async function getPublishedShop(slug: string): Promise<ShopProfile | null> {
  "use cache"
  cacheLife("hours")
  cacheTag(SHOPS_LIST_TAG, shopSlugTag(slug))

  const db = publicDb()
  const { data: shop, error } = await db
    .from("public_shops")
    .select("*")
    .eq("slug", slug)
    .maybeSingle()
  if (error) throw new Error(`Shop profile query failed: ${error.message}`)
  if (!shop) return null
  // View columns are typed as nullable; validate rather than cast (docs/03: validated explicit types).
  if (!shop.id || !shop.slug || !shop.name || !shop.place_name)
    throw new Error("Incomplete public_shops row")
  cacheTag(shopTag(shop.id))

  // Processes, products, finishing, client types (the enum's order), then the taxonomy's own sort order.
  const { data: rows, error: capError } = await db
    .from("public_shop_capabilities")
    .select("term_id, label, provision, evidence_level, confirmed_at, source_name")
    .eq("shop_id", shop.id)
    .order("kind")
    .order("sort")
  if (capError) throw new Error(`Capability query failed: ${capError.message}`)

  const capabilities = rows.map(toShopCapability)

  return {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    place: shop.place_name,
    postalCode: shop.postal_code,
    website: shop.website,
    publicEmail: shop.public_email,
    publicPhone: shop.public_phone,
    description: shop.description,
    capabilities,
  }
}
