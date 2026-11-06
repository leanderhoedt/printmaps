import Link from "next/link"

import { EmptyPanel } from "@/components/discovery/empty-panel"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"

/*
 * The empty result (COMPONENT-STATES §3, COPY §5): "No perfect match.", Clear filters when there is something to clear,
 * and Add a shop.
 */
const m = messages.explore

export function NoResults({ canClear }: { canClear: boolean }) {
  return (
    <EmptyPanel seed="explore-empty" title={m.zeroTitle}>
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
    </EmptyPanel>
  )
}
