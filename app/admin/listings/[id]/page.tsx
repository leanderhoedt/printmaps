import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { AlertBanner } from "@/components/brand/alert-banner"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { staffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { staffListings, type Precision } from "@/lib/listings"
import { format, messages } from "@/lib/messages"
import { band, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

import { changeListing } from "../actions"

// Ticket 25 (FR-019, FR-034, FR-035, FR-048): one listing's status and map precision, and the change each allows, with
// a required reason. The forms post to one Server Action with the state shown here, so a change made by someone else
// in between is reported, never overwritten. Works without JavaScript.
export const instant = false

const m = messages.admin.listings
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const PRECISIONS: Precision[] = ["exact", "city", "hidden"]

function Reason({ id }: { id: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{m.reasonLabel}</Label>
      <Textarea
        id={id}
        name="reason"
        required
        minLength={3}
        maxLength={500}
        rows={3}
        aria-describedby={`${id}-help`}
      />
      <p id={`${id}-help`} className="t-caption">
        {m.reasonHelp}
      </p>
    </div>
  )
}

export default async function ListingPage({
  params,
  searchParams,
}: PageProps<"/admin/listings/[id]">) {
  const { access, user, sessionId } = await staffSession()
  if (access.status === "unavailable") throw new Error("The staff check is unavailable") // Proxy answered 503 first
  if (access.status === "needs_mfa") redirect("/admin/mfa")
  if (access.status !== "allowed" || !user || !sessionId) notFound()
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const listings = await staffListings(appDb(), { userId: user.id, sessionId })
  if (!listings) redirect("/admin/mfa")
  const listing = listings.find((l) => l.id === id)
  if (!listing) notFound()
  const query = await searchParams
  const done = typeof query.done === "string" && query.done in m.done ? query.done : null
  const error = typeof query.error === "string" && query.error in m.errors ? query.error : null
  const action =
    listing.status === "published"
      ? { label: m.suppress, help: m.suppressHelp, variant: "destructive" as const }
      : listing.status === "suppressed"
        ? { label: m.restore, help: m.restoreHelp, variant: "default" as const }
        : listing.status === "draft" || listing.status === "pending"
          ? { label: m.publish, help: m.publishHelp, variant: "default" as const }
          : null

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin/listings" className={cn("t-label text-muted-foreground", underlineLink)}>
        {m.back}
      </Link>
      <h1 className="t-h1 mt-4 break-words">{listing.name}</h1>
      <p className="mt-3 text-muted-foreground">
        {[
          listing.place,
          format(m.statusLine, { status: m.status[listing.status] }),
          format(m.precisionLine, { precision: m.precision[listing.precision] }),
        ].join(" · ")}
      </p>
      {listing.reason ? (
        <p className="mt-2 max-w-reading">
          {format(m.lastChange, {
            date: listing.changedAt?.slice(0, 10) ?? "",
            reason: listing.reason,
          })}
        </p>
      ) : null}
      {listing.status === "published" ? (
        <p className="mt-2">
          <Link href={`/shops/${listing.slug}`} className={cn("text-link", underlineLink)}>
            {m.viewProfile}
          </Link>
        </p>
      ) : null}

      {done ? (
        <p role="status" className={cn(band, "mt-6 max-w-reading")}>
          {m.done[done as keyof typeof m.done]}
        </p>
      ) : null}
      {error ? (
        <div className="mt-6 max-w-reading">
          <AlertBanner>{m.errors[error as keyof typeof m.errors]}</AlertBanner>
        </div>
      ) : null}

      <div className="mt-10 grid max-w-reading gap-8">
        {action ? (
          <section aria-labelledby="status-title" className={cn(panel, "p-6")}>
            <h2 id="status-title" className="t-h3">
              {m.statusTitle}
            </h2>
            <p className="mt-2 text-(length:--fs-small)">{action.help}</p>
            <form action={changeListing} className="mt-5 grid gap-5">
              <input type="hidden" name="kind" value="status" />
              <input type="hidden" name="shop" value={listing.id} />
              <input type="hidden" name="seen" value={listing.status} />
              <Reason id="status-reason" />
              <Button type="submit" variant={action.variant} className="justify-self-start">
                {action.label}
              </Button>
            </form>
          </section>
        ) : null}

        <section aria-labelledby="precision-title" className={cn(panel, "p-6")}>
          <h2 id="precision-title" className="t-h3">
            {m.precisionTitle}
          </h2>
          <p className="mt-2 text-(length:--fs-small)">{m.precisionHelp}</p>
          <form action={changeListing} className="mt-5 grid gap-5">
            <input type="hidden" name="kind" value="precision" />
            <input type="hidden" name="shop" value={listing.id} />
            <input type="hidden" name="seen" value={listing.precision} />
            <div className="grid gap-2">
              <Label htmlFor="target">{m.precisionLabel}</Label>
              <NativeSelect id="target" name="target" required defaultValue="">
                <NativeSelectOption value="" disabled>
                  {m.precision[listing.precision]}
                </NativeSelectOption>
                {PRECISIONS.filter((p) => p !== listing.precision).map((p) => (
                  <NativeSelectOption
                    key={p}
                    value={p}
                    disabled={p === "exact" && !listing.hasPoint}
                  >
                    {p === "exact" && !listing.hasPoint ? m.precisionNoPoint : m.precision[p]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <Reason id="precision-reason" />
            <Button type="submit" variant="secondary" className="justify-self-start">
              {m.changePrecision}
            </Button>
          </form>
        </section>
      </div>
    </main>
  )
}
