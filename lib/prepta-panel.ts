import "server-only"

import { readFile } from "node:fs/promises"
import { join } from "node:path"

import { parseApprovedText, type ApprovedText } from "@/lib/approved-text"

/** The owner panel's product claim (content/prepta/owner-panel.md, ticket 56), or null when the file is missing. */
export async function ownerPanelClaim(): Promise<ApprovedText | null> {
  try {
    return parseApprovedText(
      await readFile(join(process.cwd(), "content/prepta/owner-panel.md"), "utf8"),
    )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
    throw error
  }
}
