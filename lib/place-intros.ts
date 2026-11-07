import "server-only"

import { readFile } from "node:fs/promises"
import { join } from "node:path"

import { listIndexable } from "@/lib/seo"

/**
 * A place's intro from content/places/<country>/<slug>.md (ticket 40, ADR-0004), or null when it has none. Approved
 * when the frontmatter names who approved it and when (content/places/README.md).
 */
export type PlaceIntro = { text: string; approved: boolean }

const SLUG = /^[a-z0-9-]+$/
const FILE = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/

export function parsePlaceIntro(markdown: string): PlaceIntro {
  // Tolerant of a byte-order mark and Windows line endings, which editors add.
  const match = FILE.exec(markdown.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n"))
  if (!match)
    throw new Error("A place intro starts with its frontmatter (content/places/README.md)")
  const field = (name: string) =>
    new RegExp(`^${name}:[ \\t]*(.*)$`, "m").exec(match[1]!)?.[1]?.trim() ?? ""
  const text = match[2]!.trim()
  if (!text) throw new Error("A place intro has no text")
  return {
    text,
    approved: Boolean(field("approved_by")) && /^\d{4}-\d{2}-\d{2}$/.test(field("approved_on")),
  }
}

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
