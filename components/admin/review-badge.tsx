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
}: {
  status: Enum<"submission_status"> | Enum<"claim_request_status"> | Enum<"report_status">
}) {
  return <Badge variant={VARIANT[status]}>{messages.admin.nominations.status[status]}</Badge>
}
