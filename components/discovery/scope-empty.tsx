import Link from "next/link"

import { ContourField } from "@/components/brand/contour-field"
import { Button } from "@/components/ui/button"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * An empty place-search scope (ticket 89, D-045): nothing within the radius yet, but shops further away, so the one
 * action is to widen. The empty-result panel's look (COMPONENT-STATES §3); the copy comes from the page.
 */
export function ScopeEmpty({
  title,
  more,
  href,
  label,
}: {
  title: string
  more: string
  href: string
  label: string
}) {
  return (
    <div
      className={cn(
        panel,
        "relative grid max-w-reading justify-items-start gap-3 overflow-hidden p-8",
      )}
    >
      <ContourField seed="explore-scope" />
      <p role="status" className="relative t-h3">
        {title}
      </p>
      <p className="relative">{more}</p>
      <Button asChild variant="secondary" className="relative">
        <Link href={href}>{label}</Link>
      </Button>
    </div>
  )
}
