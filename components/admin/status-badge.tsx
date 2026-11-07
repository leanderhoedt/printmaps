import { Badge } from "@/components/ui/badge"
import type { ListingStatus } from "@/lib/listings"
import { messages } from "@/lib/messages"

/*
 * A listing's moderation status (ticket 25, COMPONENT-STATES §3 "Moderation status badge (admin)"), on the shadcn Badge:
 * always text plus shape. Published: ink fill; draft and pending: outline; suppressed: sage with "Hidden from public";
 * archived: muted.
 */
const m = messages.admin.listings
const VARIANT = {
  published: "default",
  pending: "outline",
  draft: "outline",
  suppressed: "sage",
  archived: "muted",
} as const satisfies Record<ListingStatus, string>

export function StatusBadge({ status }: { status: ListingStatus }) {
  return (
    <Badge variant={VARIANT[status]}>
      {status === "suppressed"
        ? `${m.status.suppressed} · ${m.hiddenFromPublic}`
        : m.status[status]}
    </Badge>
  )
}
