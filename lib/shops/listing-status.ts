import "server-only"

import { publicDb } from "@/lib/db/public-client"

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** True only for a published listing's current slug. Unknown, unpublished and suppressed slugs look the same (FR-019). */
export async function isPublishedSlug(slug: string): Promise<boolean> {
  if (!SLUG.test(slug)) return false
  const { data, error } = await publicDb()
    .from("public_shops")
    .select("id")
    .eq("slug", slug)
    .limit(1)
  if (error) throw new Error(`Listing status query failed: ${error.message}`)
  return data.length > 0
}
