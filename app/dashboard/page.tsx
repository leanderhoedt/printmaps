import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"

import { ReviewBadge } from "@/components/admin/review-badge"
import { accountSession } from "@/lib/auth/server"
import { appDb } from "@/lib/db/pool"
import { format, messages } from "@/lib/messages"
import { ownerClaims, ownerShops } from "@/lib/owners"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { formatDate } from "@/lib/shops/capability-labels"
import { band, cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 48 (FR-026): an owner's home. The listings the account manages, each opening its own page, and the account's
// claims with their state. Signed out, it is the sign-in page, which returns here.
const m = messages.owner

export const instant = false

export const metadata: Metadata = { title: m.title, robots: NOT_FOR_INDEX }

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const session = await accountSession()
  if (!session) redirect("/login?next=/dashboard")
  const account = { userId: session.id, sessionToken: session.sessionToken }
  const [shops, claims] = await Promise.all([
    ownerShops(appDb(), account),
    ownerClaims(appDb(), account),
  ])
  if (!shops || !claims) redirect("/login?next=/dashboard") // the session ended in between
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <p className="t-label text-muted-foreground">{m.eyebrow}</p>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="t-lede mt-4 max-w-reading">{m.lede}</p>
      {(await searchParams).done === "unclaimed" ? (
        <p role="status" className={cn(band, "mt-6 max-w-reading")}>
          {m.unclaimed}
        </p>
      ) : null}

      <section aria-labelledby="shops" className="mt-12">
        <h2 id="shops" className="t-h2">
          {m.shopsTitle}
        </h2>
        {shops.length ? (
          <ul className="mt-5 grid max-w-reading gap-3">
            {shops.map((shop) => {
              const waiting = Object.keys(shop.pending).length
              return (
                <li
                  key={shop.id}
                  className={cn(panel, "grid justify-items-start gap-1.5 px-5 py-4")}
                >
                  <Link
                    href={`/dashboard/shops/${shop.id}`}
                    aria-label={format(m.manage, { shop: shop.name })}
                    className={cn(cardTitle, underlineLink, "break-words")}
                  >
                    {shop.name}
                  </Link>
                  <p className="text-(length:--fs-small) text-muted-foreground">
                    {format(m.lastUpdate, {
                      date: shop.lastOwnerUpdateAt ? formatDate(shop.lastOwnerUpdateAt) : m.notYet,
                    })}
                  </p>
                  {waiting ? (
                    <p className="text-(length:--fs-small)">{format(m.waiting, { n: waiting })}</p>
                  ) : null}
                </li>
              )
            })}
          </ul>
        ) : (
          <div className={cn(panel, "mt-5 grid max-w-reading justify-items-start gap-2 p-6")}>
            <p className="font-semibold">{m.shopsEmpty}</p>
            <p className="text-muted-foreground">{m.shopsEmptyBody}</p>
            <Link href="/explore" className={cn("text-link", underlineLink)}>
              {m.findShop}
            </Link>
          </div>
        )}
      </section>

      <section aria-labelledby="claims" className="mt-12">
        <h2 id="claims" className="t-h2">
          {m.claimsTitle}
        </h2>
        {claims.length ? (
          <ul className="mt-5 grid max-w-reading gap-3">
            {claims.map((claim) => (
              <li
                key={claim.id}
                className={cn(panel, "grid justify-items-start gap-1.5 px-5 py-4")}
              >
                <Link
                  href={`/dashboard/claims/${claim.id}`}
                  aria-label={format(m.viewClaim, { shop: claim.shopName })}
                  className={cn(cardTitle, underlineLink, "break-words")}
                >
                  {claim.shopName}
                </Link>
                <ReviewBadge status={claim.status} label={m.claimStatus[claim.status]} />
                <p className="text-(length:--fs-small) text-muted-foreground">
                  {format(m.claimLine, { date: formatDate(claim.createdAt.slice(0, 10)) })}
                  {claim.endedAt
                    ? ` · ${format(m.ended, { date: formatDate(claim.endedAt.slice(0, 10)) })}`
                    : null}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-5 text-muted-foreground">{m.claimsEmpty}</p>
        )}
      </section>
    </main>
  )
}
