import "server-only"

import { readFile } from "node:fs/promises"
import { join } from "node:path"

import { parseApprovedText, type ApprovedText } from "@/lib/approved-text"
import { listIndexable } from "@/lib/seo"

/**
 * A place's intro from content/places/<country>/<slug>.md (ticket 40, ADR-0004), or null when it has none. Approved
 * when the frontmatter names who approved it and when (content/places/README.md).
 */
export type PlaceIntro = ApprovedText

const SLUG = /^[a-z0-9-]+$/

export const parsePlaceIntro = parseApprovedText

export async function placeIntro(country: string, slug: string): Promise<PlaceIntro | null> {
  if (!SLUG.test(country) || !SLUG.test(slug)) return null
  try {
    return parsePlaceIntro(
      await readFile(join(process.cwd(), "content/places", country, `${slug}.md`), "utf8"),
    )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
    throw error
  }
}

/** Whether a place page is for search engines: an approved intro and enough published shops (FR-039, lib/seo.ts). */
export const placeIndexable = (intro: PlaceIntro | null, shops: number) =>
  listIndexable(Boolean(intro?.approved), shops)
