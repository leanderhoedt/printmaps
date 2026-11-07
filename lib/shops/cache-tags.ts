// Cache tags shared by public reads and the publishing service (TEST-SEAMS S6 names `shop:<id>`, `shops:list` and
// `sitemap`). A slug tag also covers "not found" results, so publishing a new listing can invalidate them.
export const shopTag = (id: string) => `shop:${id}`
export const shopSlugTag = (slug: string) => `shop-slug:${slug}`
export const SHOPS_LIST_TAG = "shops:list"
/**
 * Expired with every listing change (TEST-SEAMS S6: "the invalidation adapter recorded tags shop:D01, shops:list,
 * sitemap"), for a CDN purge at deployment (64). The sitemap itself is never cached (lib/shops/sitemap.ts).
 */
export const SITEMAP_TAG = "sitemap"
