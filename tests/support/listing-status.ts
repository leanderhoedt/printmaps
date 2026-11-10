import { listingAt } from "../../lib/shops/listing-status"

/** What the profile answers: true only for a published listing's current slug (ticket 31's resolver). */
export const isPublishedSlug = async (slug: string) =>
  (await listingAt(slug))?.outcome === "published"
