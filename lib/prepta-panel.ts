import "server-only"

import { readApprovedText, type ApprovedText } from "@/lib/approved-text"
import { report } from "@/lib/monitoring"

/**
 * The owner panel's product claim (content/prepta/owner-panel.md, ticket 56), or null. An optional panel never stops
 * the owner's page: a missing or malformed file is no claim, logged for operations.
 */
export async function ownerPanelClaim(): Promise<ApprovedText | null> {
  try {
    return await readApprovedText("prepta/owner-panel.md")
  } catch (error) {
    report({
      event: "prepta_panel_unreadable",
      detail: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}
