import type { MetadataRoute } from "next"

import { siteUrl } from "@/lib/site-url"

// Ticket 30 (FR-042; TEST-SEAMS S6): crawlers may read the public pages, so they also read each page's robots rule
// (noindex until the release gate, lib/seo.ts); they never read the admin, the owner dashboard, the API, reports, the
// sign-in flow or the design-system page. Link-preview images are `opengraph-image` routes, outside all of these.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/dashboard", "/api", "/report", "/login", "/auth", "/design-system"],
    },
    sitemap: new URL("/sitemap.xml", siteUrl()).href,
  }
}
