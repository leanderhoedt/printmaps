// The profile's structured data (ticket 09, FR-042): a LocalBusiness from public fields only. A field we do not know
// is left out, never guessed; there are no coordinates, ratings or opening hours.
import { safeExternalUrl } from "@/lib/external-link"

import type { ShopProfile } from "./profile"

type PublicShop = Pick<
  ShopProfile,
  | "slug"
  | "name"
  | "place"
  | "postalCode"
  | "country"
  | "website"
  | "publicEmail"
  | "publicPhone"
  | "description"
>

export function shopJsonLd(shop: PublicShop, siteUrl: string) {
  const page = new URL(`/shops/${shop.slug}`, siteUrl).href
  const website = safeExternalUrl(shop.website)
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${page}#shop`,
    name: shop.name,
    mainEntityOfPage: page,
    ...(website ? { url: website } : {}),
    ...(shop.description ? { description: shop.description } : {}),
    ...(shop.publicEmail ? { email: shop.publicEmail } : {}),
    ...(shop.publicPhone ? { telephone: shop.publicPhone } : {}),
    address: {
      "@type": "PostalAddress",
      addressLocality: shop.place,
      ...(shop.postalCode ? { postalCode: shop.postalCode } : {}),
      addressCountry: shop.country,
    },
  }
}

/** JSON for a <script type="application/ld+json">: "<" escaped, so no value can close the script element. */
export const jsonLdScript = (data: object) => JSON.stringify(data).replace(/</g, "\\u003c")
