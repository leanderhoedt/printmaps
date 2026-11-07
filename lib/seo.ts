// Search engines (ticket 30, FR-042, docs/04 on-site SEO). The whole site stays out of search indexes until the
// public-release gate (CLAUDE.md, docs/06): only that gate turns `index` and `follow` on, here.

/** Every page's robots rule, from the root layout. */
export const SITE_ROBOTS = { index: false, follow: false }

/** A page kept out of search indexes whatever the site's rule (an Explore variant, a place page that does not qualify),
 * its links followed only as the site's rule says. */
export const NOT_FOR_INDEX = { ...SITE_ROBOTS, index: false }

/**
 * The robots rule for an Explore link whose canonical is `canonical` (ticket 30): none of its own for the plain
 * /explore, which keeps the site's; noindex for any other search (a place, filters, a view of the map, a page). Links
 * that only carry tracking or presentation parameters have /explore as their canonical, so they keep the site's rule.
 */
export const exploreRobots = (canonical: string) =>
  canonical === "/explore" ? undefined : NOT_FOR_INDEX

/**
 * Whether a list page (a place, a capability) is for search engines: its copy approved, and at least 3 published shops
 * listed, so a thin page never reaches an index (FR-039, docs/04).
 */
export const MIN_LISTED = 3
export const listIndexable = (approved: boolean, shops: number) => approved && shops >= MIN_LISTED
