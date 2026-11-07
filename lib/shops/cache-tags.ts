// Cache tags shared by public reads and the publishing service (TEST-SEAMS S6 names `shop:<id>`, `shops:list` and
// `sitemap`). A slug tag also covers "not found" results, so publishing a new listing can invalidate them.
export const shopTag = (id: string) => `shop:${id}`
export const shopSlugTag = (slug: string) => `shop-slug:${slug}`
export const SHOPS_LIST_TAG = "shops:list"
/** The sitemap's list of published profiles (ticket 30): expired with every listing change, so a suppressed shop leaves at once. */
export const SITEMAP_TAG = "sitemap"
