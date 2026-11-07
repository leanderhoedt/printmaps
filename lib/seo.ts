// Search engines (ticket 30, FR-042, docs/04 on-site SEO). The whole site stays out of search indexes until the
// public-release gate (CLAUDE.md, docs/06): only that gate turns `index` and `follow` on, here.

/** Every page's robots rule, from the root layout. */
export const SITE_ROBOTS = { index: false, follow: false }

/** An Explore link with anything after its path (filters, a place, a view, a page): never indexed, links followed as
 * the site's rule says. The plain /explore is the one Explore page for search engines; places get their own (40). */
export const EXPLORE_VARIANT_ROBOTS = { ...SITE_ROBOTS, index: false }
