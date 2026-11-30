import Link from "next/link"
import { redirect } from "next/navigation"

import { CountryFilter } from "@/components/admin/country-filter"
import { StatusBadge } from "@/components/admin/status-badge"
import { staffPage } from "@/lib/auth/staff"
import { staffCapabilityProposals } from "@/lib/capability-updates"
import { appDb } from "@/lib/db/pool"
import { staffListings, type ListingStatus, type StaffListing } from "@/lib/listings"
import { format, messages } from "@/lib/messages"
import { filterByCountry } from "@/lib/record-countries"
import { backLink, cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 25 (FR-034, FR-035): every listing for editors and admins, the suppressed ones first with their reason and
// date (the suppressed-records queue), then those waiting to be published, then the published ones. Each opens its
// page, where the changes are made. Proxy answers 404 or 403 first; the page and the database check again.
export const instant = false

const m = messages.admin.listings

export const metadata = { title: m.title }

const day = (at: string | null) => (at ? at.slice(0, 10) : "")

function Group({
  id,
  title,
  empty,
  listings,
}: {
  id: string
  title: string
  empty: string
  listings: StaffListing[]
}) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="t-h2">
        {title} <span className="t-label text-muted-foreground">{listings.length}</span>
      </h2>
      {listings.length ? (
        <ul className="mt-5 grid gap-3">
          {listings.map((l) => (
            <li key={l.id} className={cn(panel, "grid justify-items-start gap-1.5 px-5 py-4")}>
              <Link
                href={`/admin/listings/${l.id}`}
                aria-label={format(m.manage, { name: l.name })}
                className={cn(cardTitle, underlineLink)}
              >
                {l.name}
              </Link>
              <StatusBadge status={l.status} />
              <p className="text-(length:--fs-small) text-muted-foreground">
                {[l.place, m.precision[l.precision], l.hasPoint ? null : m.noPoint]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {l.reason ? (
                <p className="text-(length:--fs-small)">
                  {format(m.lastChange, { date: day(l.changedAt), reason: l.reason })}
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

export default async function ListingsPage({ searchParams }: PageProps<"/admin/listings">) {
  const { actor } = await staffPage()
  const [all, proposals] = await Promise.all([
    staffListings(appDb(), actor),
    staffCapabilityProposals(appDb(), actor),
  ])
  const view = all && (await filterByCountry(actor, all, (l) => l.id, (await searchParams).country))
  if (!view || !proposals) redirect("/admin/mfa") // the database did not find this session's code
  const listings = view.shown
  const having = (...statuses: ListingStatus[]) =>
    listings.filter((l) => statuses.includes(l.status))
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="mt-4 max-w-reading">{m.lede}</p>
      <CountryFilter
        path="/admin/listings"
        view={view}
        note={messages.admin.countryFilter.listings}
      />
      <Group
        id="capability-updates"
        title={m.capabilityUpdatesTitle}
        empty={m.capabilityUpdatesEmpty}
        listings={listings.filter((l) => proposals.some((p) => p.shopId === l.id))}
      />
      <Group
        id="suppressed"
        title={m.suppressedTitle}
        empty={m.suppressedEmpty}
        listings={having("suppressed")}
      />
      <Group
        id="waiting"
        title={m.draftsTitle}
        empty={m.draftsEmpty}
        listings={having("draft", "pending")}
      />
      <Group
        id="published"
        title={m.publishedTitle}
        empty={m.publishedEmpty}
        listings={having("published")}
      />
      <Group
        id="archived"
        title={m.archivedTitle}
        empty={m.archivedEmpty}
        listings={having("archived")}
      />
    </main>
  )
}
