import { InboxIcon } from "lucide-react"
import Link from "next/link"

import { signOut } from "@/app/login/actions"
import { Button } from "@/components/ui/button"
import { staffPage } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { staffClaims } from "@/lib/claims"
import { staffListings, staffNominations, type ListingStatus } from "@/lib/listings"
import { format, messages } from "@/lib/messages"
import { staffMediaQueue } from "@/lib/media/assets"
import { staffReports } from "@/lib/reports"
import { panel, queueCard, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 16 (FR-053.3): the admin shell. Queues are listed here as their tickets add them: listings (25), nominations
// (32), claims (39), corrections and reports (38), imports (52), then others.
export const instant = false

const m = messages.admin

export default async function AdminPage() {
  const { access, user, actor } = await staffPage()
  const [listings, nominations, claims, reports, media] = await Promise.all([
    staffListings(appDb(), actor).then((rows) => rows ?? []),
    staffNominations(appDb(), actor).then((rows) => rows ?? []),
    staffClaims(appDb(), actor).then((rows) => rows ?? []),
    staffReports(appDb(), actor).then((rows) => rows ?? []),
    staffMediaQueue(appDb(), actor).then((rows) => rows ?? []),
  ])
  const count = (...statuses: ListingStatus[]) =>
    listings.filter((l) => statuses.includes(l.status)).length
  const ends = new Date(access.expiresAt * 1000).toISOString().slice(11, 16)
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <p className="t-label text-muted-foreground">{m.eyebrow}</p>
      <h1 className="t-h1 mt-4">{m.shellTitle}</h1>
      <p className="mt-4 max-w-reading">
        {format(m.signedInAs, {
          email: user.email ?? "",
          roles: access.roles.map((r) => m.roles[r]).join(", "),
        })}{" "}
        {format(m.sessionEnds, { time: ends })}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Link href="/admin/mfa" className={underlineLink}>
          {m.mfaLink}
        </Link>
        <form action={signOut}>
          <Button type="submit" variant="secondary">
            {m.signOut}
          </Button>
        </form>
      </div>

      <section aria-labelledby="queues" className="mt-14 section-head">
        <h2 id="queues" className="t-h2">
          {m.queuesTitle}
        </h2>
        <Link href="/admin/listings" className={cn(queueCard, "mt-6")}>
          <span className="t-h3">{m.listings.link}</span>
          <span>{m.listings.linkBody}</span>
          <span className="t-caption">
            {format(m.listings.queueCount, {
              n: count("suppressed"),
              drafts: count("draft", "pending"),
            })}
          </span>
        </Link>
        <Link href="/admin/nominations" className={cn(queueCard, "mt-4")}>
          <span className="t-h3">{m.nominations.link}</span>
          <span>{m.nominations.linkBody}</span>
          <span className="t-caption">
            {format(m.nominations.queueCount, {
              n: nominations.filter((n) => n.status === "pending").length,
            })}
          </span>
        </Link>
        <Link href="/admin/claims" className={cn(queueCard, "mt-4")}>
          <span className="t-h3">{m.claims.link}</span>
          <span>{m.claims.linkBody}</span>
          <span className="t-caption">
            {format(m.claims.queueCount, {
              n: claims.filter((c) => c.status === "pending").length,
            })}
          </span>
        </Link>
        <Link href="/admin/reports" className={cn(queueCard, "mt-4")}>
          <span className="t-h3">{m.reports.link}</span>
          <span>{m.reports.linkBody}</span>
          <span className="t-caption">
            {format(m.reports.queueCount, {
              n: reports.filter((r) => r.status === "pending").length,
            })}
          </span>
        </Link>
        <Link href="/admin/media" className={cn(queueCard, "mt-4")}>
          <span className="t-h3">{m.media.link}</span>
          <span>{m.media.linkBody}</span>
          <span className="t-caption">{format(m.media.queueCount, { n: media.length })}</span>
        </Link>
        <Link href="/admin/imports" className={cn(queueCard, "mt-4")}>
          <span className="t-h3">{m.imports.link}</span>
          <span>{m.imports.linkBody}</span>
        </Link>
        {/* Ticket 58: the atlas's health and the records waiting too long. */}
        <Link href="/admin/report" className={cn(queueCard, "mt-4")}>
          <span className="t-h3">{m.report.link}</span>
          <span>{m.report.linkBody}</span>
        </Link>
        <Link href="/admin/activity" className={cn(queueCard, "mt-4")}>
          <span className="t-h3">{m.activity.link}</span>
          <span>{m.activity.linkBody}</span>
        </Link>
        <Link href="/admin/social" className={cn(queueCard, "mt-4")}>
          <span className="t-h3">{m.social.link}</span>
          <span>{m.social.linkBody}</span>
        </Link>
        {/* Ticket 59: access requests are an admin's (FR-052.6). */}
        {access.roles.includes("admin") ? (
          <Link href="/admin/privacy" className={cn(queueCard, "mt-4")}>
            <span className="t-h3">{m.privacy.link}</span>
            <span>{m.privacy.linkBody}</span>
          </Link>
        ) : null}
        <div className={cn(panel, "mt-4 grid max-w-reading justify-items-start gap-2 p-8")}>
          <InboxIcon aria-hidden="true" className="size-8 text-cobalt" strokeWidth={1.5} />
          <p className="font-semibold">{m.queuesEmptyTitle}</p>
          <p className="text-muted-foreground">{m.queuesEmptyBody}</p>
        </div>
      </section>
    </main>
  )
}
