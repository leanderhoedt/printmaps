import Link from "next/link"
import { redirect } from "next/navigation"

import { CountryFilter } from "@/components/admin/country-filter"
import { AlertBanner } from "@/components/brand/alert-banner"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { staffPage } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { staffMediaQueue, type QueuedMedia } from "@/lib/media/assets"
import { format, messages } from "@/lib/messages"
import { filterByCountry } from "@/lib/record-countries"
import { formatDate } from "@/lib/shops/capability-labels"
import { backLink, cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

import { decideMediaAction } from "./actions"

// Ticket 50 (FR-016, FR-034; spec §8 scenario 11): the media queue for editors and admins, oldest first. Each image is
// shown as stored (no location or camera details) beside its description, rights and uses; an approval needs all of
// them (the database refuses it otherwise) and copies the file to the public files, a rejection keeps it private.
// Proxy answers 404 or 403 first; the page and the database check again.
export const instant = false

const m = messages.admin.media
const media = messages.media

export const metadata = { title: m.title }

const ERRORS = ["rights_incomplete", "erased", "reason", "gone"] as const
const DONE = ["approved", "rejected"] as const

function Item({ item, country }: { item: QueuedMedia; country: string | null }) {
  const facts: [string, string | null][] = [
    [m.altText, item.altText],
    [m.rightsHolder, item.rightsHolder],
    [m.licence, item.licence ? media.licences[item.licence] : null],
    [m.attribution, item.attribution],
    [m.consent, item.consent],
    [m.uses, item.allowedUses.map((u) => media.uses[u]).join(", ") || null],
  ]
  const reasonId = `reason-${item.id}`
  return (
    <li className={cn(panel, "grid gap-5 p-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]")}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a private file, read with the staff session */}
      <img
        src={`/admin/media/${item.id}/file`}
        alt={item.altText ?? format(m.imageOf, { name: item.fileName })}
        className="max-h-80 w-full rounded-md border border-line bg-muted object-contain"
      />
      <div className="grid content-start gap-3">
        <h2 className={cn(cardTitle, "break-words")}>
          <Link href={`/admin/listings/${item.shopId}`} className={underlineLink}>
            {item.shopName}
          </Link>
        </h2>
        <p className="t-label">
          {media.kinds[item.kind]} · {item.fileName}
        </p>
        <p className="text-(length:--fs-small) text-muted-foreground">
          {format(m.size, {
            width: item.width,
            height: item.height,
            kb: Math.round(item.bytes / 1024),
            type: item.contentType,
          })}{" "}
          · {m.sent} {formatDate(item.uploadedAt.slice(0, 10))}
        </p>
        <dl className="grid gap-2">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="font-semibold">{label}</dt>
              <dd className={cn("break-words", !value && "text-muted-foreground")}>
                {value ?? m.missing}
              </dd>
            </div>
          ))}
        </dl>
        <form action={decideMediaAction} className="grid gap-3 border-t border-line pt-4">
          <input type="hidden" name="media" value={item.id} />
          {country ? <input type="hidden" name="country" value={country} /> : null}
          <Label htmlFor={reasonId}>{m.reasonLabel}</Label>
          <Textarea id={reasonId} name="reason" rows={2} maxLength={500} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" name="decision" value="approved">
              {m.approve}
            </Button>
            <Button type="submit" name="decision" value="rejected" variant="secondary">
              {m.reject}
            </Button>
          </div>
        </form>
      </div>
    </li>
  )
}

export default async function MediaQueuePage({ searchParams }: PageProps<"/admin/media">) {
  const { actor } = await staffPage()
  const all = await staffMediaQueue(appDb(), actor)
  const { error, done, country } = await searchParams
  const view = all && (await filterByCountry(actor, all, (item) => item.shopId, country))
  if (!view) redirect("/admin/mfa") // the database did not find this session's code
  const queue = view.shown
  const problem = ERRORS.find((e) => e === error)
  const decided = DONE.find((d) => d === done)
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">
        {m.title} <span className="t-label text-muted-foreground">{queue.length}</span>
      </h1>
      <p className="mt-4 max-w-reading">{m.lede}</p>
      <CountryFilter path="/admin/media" view={view} note={messages.admin.countryFilter.waiting} />
      {problem ? (
        <div className="mt-6">
          <AlertBanner>{m.errors[problem]}</AlertBanner>
        </div>
      ) : null}
      {decided ? (
        <p role="status" className="mt-6 font-semibold">
          {m.done[decided]}
        </p>
      ) : null}
      {queue.length ? (
        <ul className="mt-8 grid gap-6">
          {queue.map((item) => (
            <Item key={item.id} item={item} country={view.selected} />
          ))}
        </ul>
      ) : (
        <p className="mt-8 text-muted-foreground">{m.empty}</p>
      )}
    </main>
  )
}
