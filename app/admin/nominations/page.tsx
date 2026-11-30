import Link from "next/link"
import { redirect } from "next/navigation"

import { CountryFilter } from "@/components/admin/country-filter"
import { ReviewBadge } from "@/components/admin/review-badge"
import { staffPage } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { staffNominations, type StaffNomination } from "@/lib/listings"
import { keepCountry } from "@/lib/country-filter"
import { format, messages } from "@/lib/messages"
import { filterByCountry } from "@/lib/record-countries"
import { backLink, cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 32 (FR-034): the nominations queue for editors and admins: the waiting ones, oldest first, then the latest
// decisions. Each opens its page, where the decision is made. Proxy answers 404 or 403 first; the page and the database
// check again.
export const instant = false

const m = messages.admin.nominations

export const metadata = { title: m.title }

function Group({
  id,
  title,
  empty,
  nominations,
  country,
}: {
  id: string
  title: string
  empty: string
  nominations: StaffNomination[]
  /** The queue's filter, which a record's page leads back to (geo-expansion ticket 08). */
  country: string | null
}) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="t-h2">
        {title} <span className="t-label text-muted-foreground">{nominations.length}</span>
      </h2>
      {nominations.length ? (
        <ul className="mt-5 grid gap-3">
          {nominations.map((n) => (
            <li key={n.id} className={cn(panel, "grid justify-items-start gap-1.5 px-5 py-4")}>
              <Link
                href={keepCountry(`/admin/nominations/${n.id}`, country)}
                aria-label={format(m.review, { name: n.shopName })}
                className={cn(cardTitle, underlineLink)}
              >
                {n.shopName}
              </Link>
              <ReviewBadge status={n.status} />
              <p className="text-(length:--fs-small) text-muted-foreground">
                {format(m.suggested, { date: n.createdAt.slice(0, 10), place: n.place })}
              </p>
              {n.possibleDuplicateOf || n.hintedShopId ? (
                <p className="text-(length:--fs-small)">
                  {n.hintedShop ? format(m.hinted, { shop: n.hintedShop }) : m.duplicateOf}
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

export default async function NominationsPage({ searchParams }: PageProps<"/admin/nominations">) {
  const { actor } = await staffPage()
  const all = await staffNominations(appDb(), actor)
  const view =
    all &&
    (await filterByCountry(
      actor,
      all,
      (n) => n.id,
      (await searchParams).country,
      (n) => n.status === "pending",
    ))
  if (!view) redirect("/admin/mfa") // the database did not find this session's code
  const nominations = view.shown
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="mt-4 max-w-reading">{m.lede}</p>
      <CountryFilter
        path="/admin/nominations"
        view={view}
        note={messages.admin.countryFilter.waiting}
      />
      <Group
        id="pending"
        title={m.pendingTitle}
        empty={m.pendingEmpty}
        country={view.selected}
        nominations={nominations.filter((n) => n.status === "pending")}
      />
      <Group
        id="decided"
        title={m.decidedTitle}
        empty={m.decidedEmpty}
        country={view.selected}
        nominations={nominations.filter((n) => n.status !== "pending")}
      />
    </main>
  )
}
