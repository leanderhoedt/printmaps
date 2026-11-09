import "server-only"

import { readFile } from "node:fs/promises"
import { join } from "node:path"

/**
 * A short text whose frontmatter names who approved it and when (`approved_by`, `approved_on`, ADR-0004): place intros
 * (ticket 40) and the PREPTA owner panel's product claim (ticket 56). Not approved until both are filled in.
 */
export type ApprovedText = { text: string; approved: boolean }

const FILE = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/

export function parseApprovedText(markdown: string): ApprovedText {
  // Tolerant of a byte-order mark and Windows line endings, which editors add.
  const match = FILE.exec(markdown.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n"))
  if (!match)
    throw new Error(
      "An approved text starts with its frontmatter, approved_by and approved_on (the README beside it)",
    )
  const field = (name: string) =>
    new RegExp(`^${name}:[ \\t]*(.*)$`, "m").exec(match[1]!)?.[1]?.trim() ?? ""
  const text = match[2]!.trim()
  if (!text) throw new Error("An approved text has no text")
  return {
    text,
    approved: Boolean(field("approved_by")) && /^\d{4}-\d{2}-\d{2}$/.test(field("approved_on")),
  }
}

/** The approved text in a file under content/, or null when there is none. */
export async function readApprovedText(path: string): Promise<ApprovedText | null> {
  try {
    return parseApprovedText(await readFile(join(process.cwd(), "content", path), "utf8"))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
    throw error
  }
}
