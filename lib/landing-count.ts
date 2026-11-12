import { format, messages } from "@/lib/messages"
import { formatDate } from "@/lib/shops/capability-labels"

const l = messages.landing

/**
 * The landing's count line (COPY §3, FR-003): "{n} print shops mapped in Belgium · last updated {date}", with
 * "demo data" between them while the listings are labelled fixtures, or "Building the atlas, one shop at a time." when
 * none is published. Without a dated listing the date is left out, never invented.
 */
export function countLine({
  total,
  demo,
  lastUpdated,
}: {
  total: number
  demo: boolean
  lastUpdated: string | null
}): string {
  if (!total) return l.countEmpty
  return [
    format(total === 1 ? l.countOne : l.count, { n: total, region: l.region }),
    demo ? l.demo : null,
    lastUpdated ? format(l.updated, { date: formatDate(lastUpdated) }) : null,
  ]
    .filter(Boolean)
    .join(" · ")
}
