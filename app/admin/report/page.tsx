import Link from "next/link"
import { redirect } from "next/navigation"

import { CountryFilter } from "@/components/admin/country-filter"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { staffReport, staffStaleQueue, type StaleRecord } from "@/lib/admin-report"
import { staffPage } from "@/lib/auth/staff"
import { countryNames } from "@/lib/countries"
import { byCountry, keepCountry } from "@/lib/country-filter"
import { appDb, publicDb } from "@/lib/db/pool"
import { format, messages } from "@/lib/messages"
import { backLink, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 58 (FR-038, FR-034, FR-052; docs/operations/FRESHNESS.md): the atlas report and the stale-records queue, for
// stepped-up editors and admins. Every figure is a count or an age the database computes from its records (migration
// 0041); no engagement figure is shown. Proxy answers 404 or 403 first; the page and the database check again.
export const instant = false

const m = messages.admin.report

export const metadata = { title: m.title }

const STATUSES = ["published", "draft", "suppressed", "archived"] as const
const QUEUES = ["claims", "nominations", "reports", "media"] as const

const share = (n: number, total: number) =>
  format(m.share, { n, total, percent: total ? Math.round((n / total) * 100) : 0 })

/** Where an editor opens a stale record. */
function recordHref(record: StaleRecord) {
  switch (record.kind) {
    case "listing":
      return `/admin/listings/${record.id}`
    case "claim":
      return `/admin/claims/${record.id}`
    case "nomination":
      return `/admin/nominations/${record.id}`
    case "report":
    case "removal":
      return `/admin/reports/${record.id}`
    case "media":
      return "/admin/media"
  }
}

function Figure({ label, value }: { label: string; value: string | number }) {
  return (
    <li className={cn(panel, "grid gap-1 px-5 py-4")}>
      <span className="text-(length:--fs-small) font-medium">{label}</span>
      <span className="t-h2 t-num">{value}</span>
    </li>
  )
}

export default async function ReportPage({ searchParams }: PageProps<"/admin/report">) {
  const { actor } = await staffPage()
  const { country: requested } = await searchParams
  const names = await countryNames(publicDb())
  const country = typeof requested === "string" && names.has(requested) ? requested : null
  const [report, stale] = await Promise.all([
    staffReport(appDb(), actor, country),
    staffStaleQueue(appDb(), actor, country),
  ])
  if (!report || !stale) redirect("/admin/mfa") // the database did not find this session's step-up
  // The filter's options (ticket 08): every country with records, and its listings, whatever the filter.
  const listings = new Map(report.countries.map((c) => [c.code, c.listings]))
  const { options } = byCountry(report.countries, (c) => [c.code], names, country)
  const filter = {
    selected: country,
    total: [...listings.values()].reduce((a, b) => a + b, 0),
    options: options.map((o) => ({ ...o, count: listings.get(o.code) ?? 0 })),
  }

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="mt-4 max-w-reading">
        {format(m.lede, { at: report.at.slice(0, 16).replace("T", " ") })}
      </p>
      <CountryFilter
        path="/admin/report"
        view={filter}
        note={messages.admin.countryFilter.listings}
      />

      <section aria-labelledby="listings" className="mt-12">
        <h2 id="listings" className="t-h2">
          {m.listingsTitle}
        </h2>
        <ul className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {STATUSES.map((status) => (
            <Figure key={status} label={m.status[status]} value={report.listings[status] ?? 0} />
          ))}
          <Figure label={m.unclaimed} value={report.unclaimed} />
        </ul>
      </section>

      <section aria-labelledby="moderation" className="mt-12">
        <h2 id="moderation" className="t-h2">
          {m.moderationTitle}
        </h2>
        <Table className="mt-5" scrollLabel={m.moderationTable}>
          <TableCaption className="sr-only">{m.moderationTitle}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{m.queue}</TableHead>
              <TableHead scope="col" className="text-right">
                {m.decided}
              </TableHead>
              <TableHead scope="col" className="text-right">
                {m.median}
              </TableHead>
              <TableHead scope="col" className="text-right">
                {m.waiting}
              </TableHead>
              <TableHead scope="col" className="text-right">
                {m.oldest}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {QUEUES.map((queue) => {
              const q = report.moderation[queue]
              return (
                <TableRow key={queue}>
                  <TableHead scope="row">{m.queues[queue]}</TableHead>
                  <TableCell className="text-right t-num">{q.decided}</TableCell>
                  <TableCell className="text-right t-num">
                    {q.medianHours === null ? m.none : format(m.hours, { n: q.medianHours })}
                  </TableCell>
                  <TableCell className="text-right t-num">{q.waiting}</TableCell>
                  <TableCell className="text-right t-num">
                    {q.oldestDays === null ? m.none : format(m.days, { n: q.oldestDays })}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </section>

      <section aria-labelledby="provenance" className="mt-12">
        <h2 id="provenance" className="t-h2">
          {m.provenanceTitle}
        </h2>
        <ul className="mt-5 grid gap-3 md:grid-cols-2">
          <Figure
            label={m.listingsWithOrigin}
            value={share(report.provenance.listingsWithOrigin, report.provenance.listings)}
          />
          <Figure
            label={m.capabilitiesWithSource}
            value={share(report.provenance.capabilitiesWithSource, report.provenance.capabilities)}
          />
        </ul>
      </section>

      <section aria-labelledby="privacy" className="mt-12">
        <h2 id="privacy" className="t-h2">
          {m.privacyTitle}
        </h2>
        <ul className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          <Figure label={m.privacyWaiting} value={report.privacy.waiting} />
          <Figure label={m.pastTarget} value={report.privacy.pastTarget} />
          <Figure label={m.pastDue} value={report.privacy.pastDue} />
          <Figure label={m.nextDue} value={report.privacy.nextDue ?? m.none} />
          <Figure label={m.decidedLate} value={report.privacy.decidedLate} />
        </ul>
      </section>

      <section aria-labelledby="stale" className="mt-12">
        <h2 id="stale" className="t-h2">
          {m.staleTitle} <span className="t-label text-muted-foreground">{stale.length}</span>
        </h2>
        <p className="mt-3 max-w-reading">{m.staleLede}</p>
        {stale.length ? (
          <Table className="mt-5" scrollLabel={m.staleTable}>
            <TableCaption className="sr-only">{m.staleTitle}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{m.kind}</TableHead>
                <TableHead scope="col">{m.record}</TableHead>
                <TableHead scope="col">{m.since}</TableHead>
                <TableHead scope="col" className="text-right">
                  {m.threshold}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stale.map((record) => (
                <TableRow key={`${record.kind}-${record.id}`}>
                  <TableCell>{m.kinds[record.kind]}</TableCell>
                  <TableHead scope="row" className="font-normal">
                    <Link href={keepCountry(recordHref(record), country)} className={underlineLink}>
                      {record.label ?? m.open}
                    </Link>
                  </TableHead>
                  <TableCell className="font-mono t-num">{record.since.slice(0, 10)}</TableCell>
                  <TableCell className="text-right t-num">
                    {format(m.days, { n: record.thresholdDays })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="mt-5 text-muted-foreground">{m.staleEmpty}</p>
        )}
      </section>
    </main>
  )
}
