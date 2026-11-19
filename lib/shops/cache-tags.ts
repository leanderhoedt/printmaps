// Tags the publishing service expires with every listing change (TEST-SEAMS S6 names `shop:<id>`, `shops:list` and
// `sitemap`). No `"use cache"` read carries them since ticket 102 (profiles read live, ADR-0007 amendment): expiring them
// still clears the visitor's router cache after a Server Action, and they are kept for a CDN purge at deployment (64).
export const shopTag = (id: string) => `shop:${id}`
export const SHOPS_LIST_TAG = "shops:list"
/**
 * Expired with every listing change (TEST-SEAMS S6: "the invalidation adapter recorded tags shop:D01, shops:list,
 * sitemap"), for a CDN purge at deployment (64). The sitemap itself is never cached (lib/shops/sitemap.ts).
 */
export const SITEMAP_TAG = "sitemap"
