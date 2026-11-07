import { Badge } from "@/components/ui/badge"
import type { Enum } from "@/lib/db/types"
import { messages } from "@/lib/messages"

/*
 * A nomination's review status (ticket 32), on the shadcn Badge like the listing status badge: waiting is an outline,
 * approved the ink fill, rejected muted. Always text.
 */
const VARIANT = { pending: "outline", approved: "default", rejected: "muted" } as const

export function NominationBadge({ status }: { status: Enum<"submission_status"> }) {
  return <Badge variant={VARIANT[status]}>{messages.admin.nominations.status[status]}</Badge>
}
