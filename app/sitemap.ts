import type { MetadataRoute } from "next"
import { connection } from "next/server"

import { indexableCapabilityPaths } from "@/lib/capabilities"
import { indexablePlacePaths } from "@/lib/place-pages"
import { publishedSlugs } from "@/lib/shops/sitemap"
import { siteUrl } from "@/lib/site-url"

// Ticket 30 (FR-042, FR-019, FR-049; TEST-SEAMS S6): the public pages and every published profile, nothing else, read
// at request time from the published projection (lib/shops/sitemap.ts), and the place pages that qualify (40);
// and the capability pages that qualify (41). No last-modified date: the record has none that follows every public change.
const PAGES = ["/", "/explore", "/about", "/methodology", "/press"]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection() // request time, so the build needs no database and every request reads the current state
  const site = siteUrl()
  const at = (path: string) => new URL(path, site).href
  return [
    ...PAGES.map((path) => ({ url: at(path) })),
    ...(await indexablePlacePaths()).map((path) => ({ url: at(path) })), // ticket 40
    ...(await indexableCapabilityPaths()).map((path) => ({ url: at(path) })), // ticket 41
    ...(await publishedSlugs()).map((slug) => ({ url: at(`/shops/${slug}`) })),
  ]
}
