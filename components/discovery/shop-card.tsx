import { ArrowRightIcon, ExternalLinkIcon } from "lucide-react"
import Link from "next/link"

import { Missing } from "@/components/shop/missing"
import { formatDistance, type Unit } from "@/lib/discovery/query"
import type { ShopResult } from "@/lib/discovery/search"
import { safeExternalUrl } from "@/lib/external-link"
import { messages } from "@/lib/messages"
import { ProvisionMark } from "@/components/shop/provision-mark"
import { evidenceLabel, provisionLabel } from "@/lib/shops/capability-labels"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * The directory card (COMPONENT-STATES §3, atlas.css .shop-card): list-position badge, name, place, up to three
 * capabilities with provision mark and evidence label, and the actions. The whole card opens the profile; the website
 * link sits above that target. A city-level listing gets the dashed badge, the city-level line and an approximate
 * distance (FR-014, ADR-0005 §4); it never shows a point. `data-shop-card` ties it to its map marker (ticket 11), which marks
 * it `aria-current` while selected.
 */
const m = messages.explore

export function ShopCard({
  shop,
  position,
  websiteFrom = "card",
  unit = "km",
}: {
  shop: ShopResult
  position: number
  /** The unit its distance reads in (ticket 12): the search's anchor's; the distance itself stays the ranking one. */
  unit?: Unit
  /** Where a click on the website counts (ticket 44): an Explore card, or a place or capability list. */
  websiteFrom?: "card" | "list"
}) {
  const website = safeExternalUrl(shop.website)
  const approximate = shop.precision !== "exact"
  return (
    <li
      data-shop-card={shop.id}
      className={cn(
        panel,
        "relative grid grid-cols-[44px_minmax(0,1fr)] gap-x-3 py-4 pr-4 pl-3.5 t-fade hover:border-ink",
        "aria-[current=true]:card-selected",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("marker mt-1 justify-self-start", approximate && "marker-approx")}
      >
        {String(position).padStart(2, "0")}
      </span>
      <div className="min-w-0">
        <h3 className="font-display text-(length:--fs-title-sm) leading-tight font-bold break-words">
          {shop.name}
        </h3>
        <p className="mt-1 text-(length:--fs-small) text-muted-foreground">
          {[shop.place, shop.postalCode, shop.isDemo && m.demoPosition].filter(Boolean).join(" · ")}
        </p>
        {approximate ? (
          <p className="mt-0.5 t-caption italic">
            {shop.precision === "city" ? m.cityLevel : m.hiddenLocation}
          </p>
        ) : null}
        {shop.distanceKm !== null ? (
          <p className="mt-1 font-mono text-(length:--fs-label) font-medium tracking-wide t-num text-muted-foreground">
            {(approximate ? m.approxDistance : m.distance).replace(
              "{distance}",
              formatDistance(shop.distanceKm, unit),
            )}
          </p>
        ) : null}
        {shop.capabilities.length ? (
          <ul data-capabilities className="mt-3 grid gap-1.5 text-(length:--fs-small)">
            {shop.capabilities.map((c) => (
              <li key={c.id}>
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span className="font-medium">{c.label}</span>
                  <span className="inline-flex items-center gap-2">
                    <ProvisionMark provision={c.provision} />
                    {provisionLabel(c.provision)}
                  </span>
                </span>
                <span className="block t-label text-muted-foreground">{evidenceLabel(c)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p data-capabilities-missing className="mt-3 text-(length:--fs-small)">
            <Missing />
          </p>
        )}
        <p
          data-card-actions
          className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-(length:--fs-small) font-medium"
        >
          <Link
            href={`/shops/${shop.slug}`}
            className="inline-flex min-h-11 items-center gap-1 no-underline after:absolute after:inset-0 after:rounded-lg md:min-h-8 pointer-coarse:min-h-11"
          >
            {m.viewProfile}
            <span className="sr-only"> {m.viewProfileSr.replace("{shop}", shop.name)}</span>
            <ArrowRightIcon aria-hidden="true" className="size-4" />
          </Link>
          {website ? (
            <a
              data-activity={websiteFrom}
              href={website}
              target="_blank"
              rel="noopener noreferrer"
              className="relative z-10 inline-flex min-h-11 items-center gap-1 md:min-h-8 pointer-coarse:min-h-11"
            >
              {m.website}
              <span className="sr-only"> {m.websiteSr.replace("{shop}", shop.name)}</span>
              <ExternalLinkIcon aria-hidden="true" className="size-4" />
            </a>
          ) : null}
        </p>
      </div>
    </li>
  )
}
