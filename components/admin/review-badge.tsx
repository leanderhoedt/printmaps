import { Badge } from "@/components/ui/badge"
import type { Enum } from "@/lib/db/types"
import { messages } from "@/lib/messages"

/*
 * A nomination's, a claim's or a report's review status (tickets 32, 39 and 38), on the shadcn Badge like the listing status badge:
 * waiting is an outline, approved the ink fill, rejected the error outline (COMPONENT-STATES §3). Always text.
 */
const VARIANT = { pending: "outline", approved: "default", rejected: "destructive" } as const

export function ReviewBadge({
  status,
  label = messages.admin.nominations.status[status],
}: {
  status: Enum<"submission_status"> | Enum<"claim_request_status"> | Enum<"report_status">
  /** The status in the reader's words, such as an owner's "In review" (ticket 48). */
  label?: string
}) {
  return <Badge variant={VARIANT[status]}>{label}</Badge>
}
