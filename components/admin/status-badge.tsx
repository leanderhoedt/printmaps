import { cva } from "class-variance-authority"

import type { ListingStatus } from "@/lib/listings"
import { messages } from "@/lib/messages"

/*
 * The moderation status badge (ticket 25, COMPONENT-STATES §3 "Moderation status badge (admin)"): always text plus
 * shape, never colour alone. Published: ink fill; pending: outline; draft and archived: dashed outline; suppressed:
 * sage with "Hidden from public".
 */
const m = messages.admin.listings
const badge = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-(length:--fs-label) font-medium tracking-wide uppercase",
  {
    variants: {
      status: {
        published: "border-ink bg-ink text-paper",
        pending: "border-ink",
        draft: "border-dashed border-ink",
        suppressed: "border-sage bg-sage text-ink",
        archived: "border-dashed border-muted-foreground text-muted-foreground",
      },
    },
  },
)

export function StatusBadge({ status }: { status: ListingStatus }) {
  return (
    <span className={badge({ status })}>
      {status === "suppressed"
        ? `${m.status.suppressed} · ${m.hiddenFromPublic}`
        : m.status[status]}
    </span>
  )
}
