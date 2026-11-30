// The profile's structured data (ticket 09, FR-042): a LocalBusiness from public fields only. A field we do not know
// is left out, never guessed; there are no coordinates, ratings or opening hours.
import { safeExternalUrl } from "@/lib/external-link"
import { phoneText } from "@/lib/shops/phone"

import type { ShopProfile } from "./profile"

type PublicShop = Pick<
  ShopProfile,
  | "slug"
  | "name"
  | "place"
  | "postalCode"
  | "region"
  | "addressFormat"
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
    ...(shop.publicPhone ? { telephone: phoneText(shop.publicPhone, shop.country) } : {}),
    address: {
      "@type": "PostalAddress",
      addressLocality: shop.place,
      // Only where the country's address line names the region (ticket 12): BE, NL and LU stay as they were.
      ...(shop.region && shop.addressFormat.includes("{region}")
        ? { addressRegion: shop.region }
        : {}),
      ...(shop.postalCode ? { postalCode: shop.postalCode } : {}),
      addressCountry: shop.country,
    },
  }
}

/**
 * A list page's structured data (tickets 40 and 41): the page and the profiles it lists, in its order, and nothing
 * claimed beyond the cards.
 */
export const shopListJsonLd = (
  name: string,
  path: string,
  shops: { slug: string; name: string }[],
  siteUrl: URL,
) => ({
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  name,
  url: new URL(path, siteUrl).href,
  mainEntity: {
    "@type": "ItemList",
    numberOfItems: shops.length, // the shops this page lists
    itemListElement: shops.map((shop, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: new URL(`/shops/${shop.slug}`, siteUrl).href,
      name: shop.name,
    })),
  },
})

/** JSON for a <script type="application/ld+json">: "<" escaped, so no value can close the script element. */
export const jsonLdScript = (data: object) => JSON.stringify(data).replace(/</g, "\\u003c")
