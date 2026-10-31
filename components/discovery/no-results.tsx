import Link from "next/link"

import { ContourField } from "@/components/brand/contour-field"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * The empty result (COMPONENT-STATES §3, COPY §5): "No perfect match.", Clear filters when there is something to clear,
 * and Add a shop. The contour field is decorative.
 */
const m = messages.explore

export function NoResults({ canClear }: { canClear: boolean }) {
  return (
    <div
      className={cn(
        panel,
        "relative grid max-w-reading justify-items-start gap-3 overflow-hidden p-8",
      )}
    >
      <ContourField seed="explore-empty" />
      <p role="status" className="relative t-h3">
        {m.zeroTitle}
      </p>
      <p className="relative">{m.zeroBody}</p>
      <div className="relative flex flex-wrap gap-3">
        {canClear ? (
          <Button asChild variant="secondary">
            <Link href="/explore">{m.clear}</Link>
          </Button>
        ) : null}
        <Button asChild variant="outline">
          <Link href="/add-shop">{messages.nav.addShop}</Link>
        </Button>
      </div>
    </div>
  )
}
