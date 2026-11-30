import Link from "next/link"
import { redirect } from "next/navigation"

import { CountryFilter } from "@/components/admin/country-filter"
import { ReviewBadge } from "@/components/admin/review-badge"
import { staffPage } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { keepCountry } from "@/lib/country-filter"
import { format, messages } from "@/lib/messages"
import { filterByCountry } from "@/lib/record-countries"
import { reportKindLine, staffReports, type StaffReport } from "@/lib/reports"
import { backLink, cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 38 (FR-021, FR-034): the corrections and reports queue for editors and admins: the waiting ones, oldest first,
// then the latest decisions. Each opens its page, where the decision is made. Proxy answers 404 or 403 first; the page
// and the database check again.
export const instant = false

const m = messages.admin.reports

export const metadata = { title: m.title }

function Group({
  id,
  title,
  empty,
  reports,
  country,
}: {
  id: string
  title: string
  empty: string
  reports: StaffReport[]
  /** The queue's filter, which a record's page leads back to (geo-expansion ticket 08). */
  country: string | null
}) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="t-h2">
        {title} <span className="t-label text-muted-foreground">{reports.length}</span>
      </h2>
      {reports.length ? (
        <ul className="mt-5 grid gap-3">
          {reports.map((r) => (
            <li key={r.id} className={cn(panel, "grid justify-items-start gap-1.5 px-5 py-4")}>
              <Link
                href={keepCountry(`/admin/reports/${r.id}`, country)}
                aria-label={format(m.review, { shop: r.shopName })}
                className={cn(cardTitle, underlineLink, "break-words")}
              >
                {r.shopName}
              </Link>
              <ReviewBadge status={r.status} />
              <p className="text-(length:--fs-small)">{reportKindLine(r)}</p>
              {r.dueOn && r.status === "pending" ? (
                <p className="text-(length:--fs-small) font-semibold">
                  {format(m.target, {
                    date: r.dueOn,
                    target: new Date(Date.parse(r.createdAt) + 7 * 86_400_000)
                      .toISOString()
                      .slice(0, 10),
                  })}
                </p>
              ) : null}
              <p className="text-(length:--fs-small) text-muted-foreground">
                {format(m.received, { date: r.createdAt.slice(0, 10) })}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-muted-foreground">{empty}</p>
      )}
    </section>
  )
}

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const { actor } = await staffPage()
  const all = await staffReports(appDb(), actor)
  const view =
    all &&
    (await filterByCountry(
      actor,
      all,
      (r) => r.shopId,
      (await searchParams).country,
      (r) => r.status === "pending",
    ))
  if (!view) redirect("/admin/mfa") // the database did not find this session's code
  const reports = view.shown
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="mt-4 max-w-reading">{m.lede}</p>
      <CountryFilter
        path="/admin/reports"
        view={view}
        note={messages.admin.countryFilter.waiting}
      />
      <Group
        id="pending"
        title={m.pendingTitle}
        empty={m.pendingEmpty}
        country={view.selected}
        reports={reports.filter((r) => r.status === "pending")}
      />
      <Group
        id="decided"
        title={m.decidedTitle}
        empty={m.decidedEmpty}
        country={view.selected}
        reports={reports.filter((r) => r.status !== "pending")}
      />
    </main>
  )
}
