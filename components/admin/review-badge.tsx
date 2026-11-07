import { Badge } from "@/components/ui/badge"
import type { Enum } from "@/lib/db/types"
import { messages } from "@/lib/messages"

/*
 * A nomination's or a claim's review status (tickets 32 and 39), on the shadcn Badge like the listing status badge:
 * waiting is an outline, approved the ink fill, rejected the error outline (COMPONENT-STATES §3). Always text.
 */
const VARIANT = { pending: "outline", approved: "default", rejected: "destructive" } as const

export function ReviewBadge({
  status,
}: {
  status: Enum<"submission_status"> | Enum<"claim_request_status">
}) {
  return <Badge variant={VARIANT[status]}>{messages.admin.nominations.status[status]}</Badge>
}
