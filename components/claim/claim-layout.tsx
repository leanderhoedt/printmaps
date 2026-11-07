import { EyeOffIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"

import { ProvisionMark } from "@/components/shop/provision-mark"
import { Badge } from "@/components/ui/badge"
import { format, messages } from "@/lib/messages"
import { provisionLabel } from "@/lib/shops/capability-labels"
import type { ShopProfile } from "@/lib/shops/profile"
import { band, cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * The claim flow's page (ticket 33, the approved D-025 claim design): the step's own column, and beside it the listing
 * as the public sees it, what claiming is not, and the privacy note. Public listing data only.
 */
const m = messages.claim

export function ClaimLayout({
  shop,
  top,
  children,
}: {
  shop: ShopProfile | null
  /** Above both columns, such as a breadcrumb. */
  top?: ReactNode
  children: ReactNode
}) {
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      {top}
      <div
        className={cn(
          "grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-16",
          top && "mt-8",
        )}
      >
        <div className="max-w-reading">{children}</div>
        {shop ? <ClaimAside shop={shop} /> : null}
      </div>
    </main>
  )
}

function ClaimAside({ shop }: { shop: ShopProfile }) {
  const first = shop.capabilities[0]
  return (
    <aside className="grid content-start gap-4">
      <div className={cn(panel, "grid justify-items-start gap-1.5 p-5")}>
        <p className="t-label text-muted-foreground">
          {[
            format(messages.profile.number, { n: String(shop.catalogueNumber).padStart(3, "0") }),
            shop.place,
            shop.precision === "city" && m.cityLevel,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className={cn(cardTitle, "break-words")}>{shop.name}</p>
        {first ? (
          <p className="inline-flex items-center gap-2 text-(length:--fs-small)">
            <ProvisionMark provision={first.provision} />
            {first.label} — {provisionLabel(first.provision).toLowerCase()}
          </p>
        ) : null}
        {shop.claimStatus === "unclaimed" ? (
          <Badge variant="outline">{m.notClaimedYet}</Badge>
        ) : null}
      </div>
      <section aria-labelledby="claim-not" className={cn(panel, "p-5")}>
        <h2 id="claim-not" className={cardTitle}>
          {m.notTitle}
        </h2>
        <ul className="mt-3 grid gap-2">
          {[m.notSeal, m.notCheck].map((text) => (
            <li key={text} className="flex gap-3">
              <XIcon aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
              {text}
            </li>
          ))}
        </ul>
      </section>
      <p className={cn(band, "flex gap-3 text-(length:--fs-small)")}>
        <EyeOffIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {m.privacy}
      </p>
    </aside>
  )
}
