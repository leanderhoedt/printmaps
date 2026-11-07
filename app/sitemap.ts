import type { MetadataRoute } from "next"
import { connection } from "next/server"

import { publishedProfiles } from "@/lib/shops/sitemap"
import { siteUrl } from "@/lib/site-url"

// Ticket 30 (FR-042, FR-019, FR-049; TEST-SEAMS S6): the public pages and every published profile, nothing else.
// Read at request time from a cached list (lib/shops/sitemap.ts) that a listing change expires; place and capability
// pages add themselves when they qualify (40, 41).
const PAGES = ["/", "/explore", "/about", "/methodology", "/press", "/add-shop"]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection() // request time: the build never needs the database
  const site = siteUrl()
  const at = (path: string) => new URL(path, site).href
  return [
    ...PAGES.map((path) => ({ url: at(path) })),
    ...(await publishedProfiles()).map(({ slug, updated }) => ({
      url: at(`/shops/${slug}`),
      ...(updated && { lastModified: updated }),
    })),
  ]
}
