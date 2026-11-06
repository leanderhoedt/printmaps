import type { ReactNode } from "react"

import { ContourField } from "@/components/brand/contour-field"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * The empty-result panel (COMPONENT-STATES §3): a decorative contour field, a status title and what to do next. Both
 * Explore empties use it: no match at all (NoResults) and an empty place-search scope (ticket 89).
 */
export function EmptyPanel({
  seed,
  title,
  children,
}: {
  seed: string
  title: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        panel,
        "relative grid max-w-reading justify-items-start gap-3 overflow-hidden p-8",
      )}
    >
      <ContourField seed={seed} />
      <p role="status" className="relative t-h3">
        {title}
      </p>
      <div className="relative grid justify-items-start gap-3">{children}</div>
    </div>
  )
}
