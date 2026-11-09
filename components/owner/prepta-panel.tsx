import { ArrowUpRightIcon } from "lucide-react"

import { messages } from "@/lib/messages"
import type { PreptaResource } from "@/lib/prepta"
import { cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * "Free artwork check by PREPTA" (ticket 56, FR-031, COPY §9, wording approved 2026-11-09, D-050): an optional resource for
 * owners, only on their own listing's page
 * and only when lib/prepta.ts's preptaPanel allows it. The link carries only the documented referral parameters and
 * no referrer, so neither the owner nor the listing travels with it (FR-033); a click counts prepta_resource_opened
 * by the beacon (ticket 44).
 */
const m = messages.owner.prepta

export function PreptaPanel({ resource }: { resource: PreptaResource }) {
  return (
    <section aria-labelledby="prepta-title" className={cn(panel, "grid gap-3 p-6")}>
      <h2 id="prepta-title" className={cardTitle}>
        {m.label}
      </h2>
      <p>{resource.text}</p>
      <a
        href={resource.href}
        target="_blank"
        rel="noopener noreferrer"
        referrerPolicy="no-referrer"
        data-prepta=""
        className={cn(
          "inline-flex min-h-11 items-center gap-1 justify-self-start text-link",
          underlineLink,
        )}
      >
        {m.link}
        <ArrowUpRightIcon aria-hidden="true" className="size-4" />
        <span className="sr-only"> {messages.chrome.opensInNewTab}</span>
      </a>
    </section>
  )
}
