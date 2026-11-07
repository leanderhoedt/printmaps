import Link from "next/link"
import { redirect } from "next/navigation"

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EVENTS, staffActivity, type ActivityEvent, type ActivityRow } from "@/lib/activity"
import { staffPage } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { format, messages } from "@/lib/messages"
import { backLink, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 44 (FR-033; spec §1 success metrics): the aggregate counts, for editors and admins: each event over the last
// 7 days against the 7 before, the north-star proxy (a search leading to a shop), and the last 14 days by day. Proxy
// answers 404 or 403 first; the page and the database check again.
export const instant = false

const m = messages.admin.activity

export const metadata = { title: m.title }

const EVENT_NAMES = Object.keys(EVENTS) as ActivityEvent[]

/** The north-star proxy: a profile opened from Explore, or a shop's website clicked on a result card. */
const northStar = (r: ActivityRow) =>
  (r.event === "profile_opened" && r.dimension === "search") ||
  (r.event === "external_shop_click" && r.dimension === "card")

const sum = (rows: ActivityRow[], keep: (r: ActivityRow) => boolean) =>
  rows.filter(keep).reduce((n, r) => n + Number(r.count), 0)

export default async function ActivityPage() {
  const { actor } = await staffPage()
  const rows = await staffActivity(appDb(), actor, 14)
  if (!rows) redirect("/admin/mfa") // the database did not find this session's code
  const today = new Date()
  const dayAgo = (n: number) =>
    new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - n))
      .toISOString()
      .slice(0, 10)
  const days = Array.from({ length: 14 }, (_, i) => dayAgo(i))
  const thisWeek = new Set(days.slice(0, 7))
  const week = (r: ActivityRow) => thisWeek.has(r.day)
  const before = (r: ActivityRow) => !thisWeek.has(r.day)
  const totals = [
    ...EVENT_NAMES.map((event) => ({
      key: event,
      label: m.events[event],
      now: sum(rows, (r) => week(r) && r.event === event),
      then: sum(rows, (r) => before(r) && r.event === event),
    })),
    {
      key: "north-star",
      label: m.northStar,
      now: sum(rows, (r) => week(r) && northStar(r)),
      then: sum(rows, (r) => before(r) && northStar(r)),
    },
  ]
  const daily = [
    "search_performed",
    "filter_applied",
    "profile_opened",
    "external_shop_click",
  ] as const

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="mt-4 max-w-reading">{m.lede}</p>

      <section aria-labelledby="week" className="mt-12">
        <h2 id="week" className="t-h2">
          {m.weekTitle}
        </h2>
        <ul className="mt-5 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {totals.map((t) => (
            <li key={t.key} className={cn(panel, "grid gap-1 px-5 py-4")}>
              <span className="text-(length:--fs-small) font-medium">{t.label}</span>
              <span className="t-h2 t-num">{t.now}</span>
              <span className="t-caption">{format(m.previous, { n: t.then })}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 t-caption max-w-reading">{m.northStarHelp}</p>
      </section>

      <section aria-labelledby="daily" className="mt-12">
        <h2 id="daily" className="t-h2">
          {m.dailyTitle}
        </h2>
        {rows.length ? (
          <Table className="mt-5" scrollLabel={m.tableLabel}>
            <TableCaption className="sr-only">{m.dailyTitle}</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{m.day}</TableHead>
                {daily.map((event) => (
                  <TableHead key={event} scope="col" className="text-right">
                    {m.events[event]}
                  </TableHead>
                ))}
                <TableHead scope="col" className="text-right">
                  {m.northStar}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {days.map((day) => (
                <TableRow key={day}>
                  <TableHead scope="row" className="font-mono t-num">
                    {day}
                  </TableHead>
                  {daily.map((event) => (
                    <TableCell key={event} className="text-right t-num">
                      {sum(rows, (r) => r.day === day && r.event === event)}
                    </TableCell>
                  ))}
                  <TableCell className="text-right t-num">
                    {sum(rows, (r) => r.day === day && northStar(r))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="mt-5 text-muted-foreground">{m.empty}</p>
        )}
      </section>
    </main>
  )
}
