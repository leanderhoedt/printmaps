import "server-only"

import { join } from "node:path"

import { readApprovedText, type ApprovedText } from "@/lib/approved-text"
import { listIndexable } from "@/lib/seo"

const SLUG = /^[a-z0-9-]+$/

/**
 * A place's intro from content/places/<country>/<slug>.md (ticket 40, ADR-0004), or null when it has none. Approved
 * when the frontmatter names who approved it and when (content/places/README.md).
 */
export async function placeIntro(country: string, slug: string): Promise<ApprovedText | null> {
  if (!SLUG.test(country) || !SLUG.test(slug)) return null
  return readApprovedText(join("places", country, `${slug}.md`))
}

/** Whether a place page is for search engines: an approved intro and enough published shops (FR-039, lib/seo.ts). */
export const placeIndexable = (intro: ApprovedText | null, shops: number) =>
  listIndexable(Boolean(intro?.approved), shops)
