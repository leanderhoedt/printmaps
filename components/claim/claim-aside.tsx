import { EyeOffIcon, XIcon } from "lucide-react"

import { ProvisionMark } from "@/components/shop/provision-mark"
import { Badge } from "@/components/ui/badge"
import { format, messages } from "@/lib/messages"
import { provisionLabel } from "@/lib/shops/capability-labels"
import type { ShopProfile } from "@/lib/shops/profile"
import { band, cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * The claim flow's side column (ticket 33, the approved D-025 claim design): the listing as the public sees it, what
 * claiming is not, and the privacy note. Public listing data only.
 */
const m = messages.claim

export function ClaimAside({ shop }: { shop: ShopProfile }) {
  const first = shop.capabilities[0]
  return (
    <aside className="grid content-start gap-4">
      <div className={cn(panel, "grid justify-items-start gap-1.5 p-5")}>
        <p className="t-label text-muted-foreground">
          {[
            format(messages.profile.number, { n: String(shop.catalogueNumber).padStart(3, "0") }),
            shop.place,
            shop.precision !== "exact" && m.cityLevel,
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
