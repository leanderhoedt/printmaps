import Link from "next/link"
import { redirect } from "next/navigation"

import { CountryFilter } from "@/components/admin/country-filter"
import { ReviewBadge } from "@/components/admin/review-badge"
import { staffPage } from "@/lib/auth/staff"
import { staffClaims, type StaffClaim } from "@/lib/claims"
import { appDb } from "@/lib/db/pool"
import { keepCountry } from "@/lib/country-filter"
import { format, messages } from "@/lib/messages"
import { filterByCountry } from "@/lib/record-countries"
import { backLink, cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 39 (FR-025, FR-034): the claims queue for editors and admins: the waiting ones, oldest first, then the latest
// decisions. Each opens its page, where the decision is made. Proxy answers 404 or 403 first; the page and the database
// check again.
export const instant = false

const m = messages.admin.claims

export const metadata = { title: m.title }

function Group({
  id,
  title,
  empty,
  claims,
  country,
}: {
  id: string
  title: string
  empty: string
  claims: StaffClaim[]
  /** The queue's filter, which a record's page leads back to (geo-expansion ticket 08). */
  country: string | null
}) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="t-h2">
        {title} <span className="t-label text-muted-foreground">{claims.length}</span>
      </h2>
      {claims.length ? (
        <ul className="mt-5 grid gap-3">
          {claims.map((c) => (
            <li key={c.id} className={cn(panel, "grid justify-items-start gap-1.5 px-5 py-4")}>
              <Link
                href={keepCountry(`/admin/claims/${c.id}`, country)}
                aria-label={format(m.review, { shop: c.shopName, claimant: c.claimant })}
                className={cn(cardTitle, underlineLink)}
              >
                {c.shopName}
              </Link>
              <ReviewBadge status={c.status} />
              <p className="text-(length:--fs-small) break-all text-muted-foreground">
                {format(m.requested, { date: c.createdAt.slice(0, 10), claimant: c.claimant })}
              </p>
              {c.status === "pending" && c.competing ? (
                <p className="text-(length:--fs-small)">
                  {format(c.competing === 1 ? m.competingOne : m.competingMany, {
                    n: c.competing,
                  })}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-muted-foreground">{empty}</p>
      )}
    </section>
  )
}

export default async function ClaimsPage({ searchParams }: PageProps<"/admin/claims">) {
  const { actor } = await staffPage()
  const all = await staffClaims(appDb(), actor)
  const view =
    all &&
    (await filterByCountry(
      actor,
      all,
      (c) => c.shopId,
      (await searchParams).country,
      (c) => c.status === "pending",
    ))
  if (!view) redirect("/admin/mfa") // the database did not find this session's code
  const claims = view.shown
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="mt-4 max-w-reading">{m.lede}</p>
      <CountryFilter path="/admin/claims" view={view} note={messages.admin.countryFilter.waiting} />
      <Group
        id="pending"
        title={m.pendingTitle}
        empty={m.pendingEmpty}
        country={view.selected}
        claims={claims.filter((c) => c.status === "pending")}
      />
      <Group
        id="decided"
        title={m.decidedTitle}
        empty={m.decidedEmpty}
        country={view.selected}
        claims={claims.filter((c) => c.status !== "pending")}
      />
    </main>
  )
}
