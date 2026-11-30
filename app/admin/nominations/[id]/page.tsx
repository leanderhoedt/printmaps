import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"

import { ReviewBadge } from "@/components/admin/review-badge"
import { AlertBanner } from "@/components/brand/alert-banner"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { staffPage } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { safeExternalUrl } from "@/lib/external-link"
import { countryParam, keepCountry } from "@/lib/country-filter"
import { nominationDuplicates } from "@/lib/duplicates"
import { staffNominations } from "@/lib/listings"
import { format, messages } from "@/lib/messages"
import { backLink, band, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

import { decideNomination } from "../actions"

// Ticket 32 (FR-034, FR-035, FR-023): one nomination as submitted, its duplicate signals and whether the submitter
// asked to hear back (never their address), and the decision: approve as a private draft or reject, with a reason
// and an optional internal note. A decided nomination shows its decision. Everything the visitor typed is shown as
// text.
export const instant = false

const m = messages.admin.nominations

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="grid gap-1">
      <dt className="t-label text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-line">{value || m.notGiven}</dd>
    </div>
  )
}

export default async function NominationPage({
  params,
  searchParams,
}: PageProps<"/admin/nominations/[id]">) {
  const { actor } = await staffPage()
  const id = z.uuid().safeParse((await params).id).data
  if (!id) notFound()
  const nominations = await staffNominations(appDb(), actor)
  if (!nominations) redirect("/admin/mfa")
  // ponytail: the queue holds the waiting ones and the 50 latest decisions; an older decision is a 404 here.
  const nomination = nominations.find((n) => n.id === id)
  if (!nomination) notFound()
  const query = await searchParams
  const filter = countryParam.parse(query.country) // the queue's, to lead back to
  const done =
    typeof query.done === "string" && Object.hasOwn(m.done, query.done) ? query.done : null
  const error =
    typeof query.error === "string" && Object.hasOwn(m.errors, query.error) ? query.error : null
  const website = safeExternalUrl(nomination.website)
  // Ticket 37: every listing that may be this shop, whatever its status, with its reasons.
  const candidates = await nominationDuplicates(appDb(), actor, nomination.id)
  if (!candidates) redirect("/admin/mfa")

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href={keepCountry("/admin/nominations", filter)} className={backLink}>
        {m.back}
      </Link>
      <h1 className="t-h1 mt-4 break-words">{nomination.shopName}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-muted-foreground">
        <ReviewBadge status={nomination.status} />
        <span>
          {format(m.suggested, {
            date: nomination.createdAt.slice(0, 10),
            place: nomination.place,
          })}
        </span>
      </div>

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
        <section aria-label={nomination.shopName} className={cn(panel, "p-6")}>
          <dl className="grid gap-5">
            <div className="grid gap-1">
              <dt className="t-label text-muted-foreground">{m.website}</dt>
              <dd className="break-words">
                {website ? (
                  <a
                    href={website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn("text-link", underlineLink)}
                  >
                    {nomination.website}
                  </a>
                ) : (
                  (nomination.website ?? m.notGiven)
                )}
              </dd>
            </div>
            <Field label={m.identification} value={nomination.identification} />
            <Field label={m.context} value={nomination.context} />
          </dl>
          <p className="mt-5 text-(length:--fs-small)">
            {nomination.wantsUpdates ? m.wantsUpdates : m.noUpdates}
          </p>
          {nomination.possibleDuplicateOf ? (
            <p className="mt-2 text-(length:--fs-small)">
              {m.duplicateOf}{" "}
              <Link
                href={keepCountry(`/admin/nominations/${nomination.possibleDuplicateOf}`, filter)}
                className={cn("text-link", underlineLink)}
              >
                {m.earlier}
              </Link>
            </p>
          ) : null}
          {nomination.hintedShopId && nomination.hintedShop ? (
            <p className="mt-2 text-(length:--fs-small)">
              {format(m.hinted, { shop: nomination.hintedShop })}{" "}
              <Link
                href={`/admin/listings/${nomination.hintedShopId}`}
                className={cn("text-link", underlineLink)}
              >
                {format(m.hintedLink, { shop: nomination.hintedShop })}
              </Link>
            </p>
          ) : null}
        </section>

        <section aria-labelledby="candidates-title" className={cn(panel, "p-6")}>
          <h2 id="candidates-title" className="t-h3">
            {m.candidatesTitle}
          </h2>
          <p className="mt-2 text-(length:--fs-small)">{m.candidatesHelp}</p>
          {candidates.length ? (
            <ul className="mt-4 grid gap-3">
              {candidates.map((c) => (
                <li key={c.id} className="text-(length:--fs-small)">
                  <Link href={`/admin/listings/${c.id}`} className={cn("text-link", underlineLink)}>
                    {c.name}
                  </Link>
                  <span className="text-muted-foreground">
                    {" · "}
                    {format(m.candidateStatus, {
                      status: messages.admin.listings.status[c.status],
                    })}
                    {" · "}
                    {c.reasons.map((r) => m.reasons[r]).join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-(length:--fs-small) text-muted-foreground">
              {m.candidatesNone}
            </p>
          )}
        </section>

        <section aria-labelledby="decision-title" className={cn(panel, "p-6")}>
          <h2 id="decision-title" className="t-h3">
            {m.decisionTitle}
          </h2>
          {nomination.status === "pending" ? (
            <>
              <p className="mt-2 text-(length:--fs-small)">{m.decisionHelp}</p>
              <form action={decideNomination} className="mt-5 grid gap-5">
                <input type="hidden" name="submission" value={nomination.id} />
                {filter ? <input type="hidden" name="country" value={filter} /> : null}
                <div className="grid gap-2">
                  <Label htmlFor="reason">{m.reasonLabel}</Label>
                  <Textarea
                    id="reason"
                    name="reason"
                    required
                    minLength={3}
                    maxLength={500}
                    rows={3}
                    aria-describedby="reason-help"
                  />
                  <p id="reason-help" className="t-caption">
                    {m.reasonHelp}
                  </p>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="note">{m.noteLabel}</Label>
                  <Textarea
                    id="note"
                    name="note"
                    maxLength={2000}
                    rows={3}
                    aria-describedby="note-help"
                  />
                  <p id="note-help" className="t-caption">
                    {m.noteHelp}
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button type="submit" name="decision" value="approved">
                    {m.approve}
                  </Button>
                  <Button type="submit" name="decision" value="rejected" variant="secondary">
                    {m.reject}
                  </Button>
                </div>
              </form>
            </>
          ) : (
            <div className="mt-3 grid justify-items-start gap-2">
              <p className="break-words">
                {format(m.decided, {
                  status: m.status[nomination.status],
                  date: nomination.decidedAt?.slice(0, 10) ?? "",
                  reason: nomination.reason ?? "",
                })}
              </p>
              {nomination.note ? (
                <p className="text-(length:--fs-small) break-words whitespace-pre-line text-muted-foreground">
                  {format(m.note, { note: nomination.note })}
                </p>
              ) : null}
              {nomination.shopId ? (
                <Link
                  href={`/admin/listings/${nomination.shopId}`}
                  className={cn("text-link", underlineLink)}
                >
                  {m.openListing}
                </Link>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
