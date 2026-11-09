import Link from "next/link"

import { EmptyPanel } from "@/components/discovery/empty-panel"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"

/*
 * The empty result (COMPONENT-STATES §3, COPY §5): "No perfect match.", Clear filters when there is something to clear
 * (`clearHref`: the same search without its filters; or, without filters, Clear search, without its text, with its own
 * body), and Add a shop.
 */
const m = messages.explore

export function NoResults({
  clearHref,
  clearLabel = m.clear,
  body = m.zeroBody,
}: {
  clearHref?: string
  clearLabel?: string
  body?: string
}) {
  return (
    <EmptyPanel seed="explore-empty" title={m.zeroTitle}>
      <p>{body}</p>
      <div className="flex flex-wrap gap-3">
        {clearHref ? (
          <Button asChild variant="secondary">
            <Link href={clearHref}>{clearLabel}</Link>
          </Button>
        ) : null}
        <Button asChild variant="outline">
          <Link href="/add-shop">{messages.nav.addShop}</Link>
        </Button>
      </div>
    </EmptyPanel>
  )
}
