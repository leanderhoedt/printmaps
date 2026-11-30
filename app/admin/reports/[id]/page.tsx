import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"

import { ReviewBadge } from "@/components/admin/review-badge"
import { AlertBanner } from "@/components/brand/alert-banner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { staffPage } from "@/lib/auth/staff"
import { countryParam, keepCountry } from "@/lib/country-filter"
import { appDb } from "@/lib/db/pool"
import { safeExternalUrl } from "@/lib/external-link"
import { checkboxLabel } from "@/lib/field-control"
import { listingWarnings } from "@/lib/listings"
import { format, messages } from "@/lib/messages"
import { CONTACT_FIELDS } from "@/lib/owners"
import { APPLIED_FIELDS, fieldLabel, reportKindLine, staffReports } from "@/lib/reports"
import { phoneText } from "@/lib/shops/phone"
import { backLink, band, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

import { decideReportAction, hideListingAction, resendNoticeAction } from "../actions"

// Ticket 38 (FR-021, FR-035; spec §8 scenario 4; TEST-SEAMS S2 C-XSS): one report as sent and the decision, with a reason and an optional internal note. Approving a
// correction of the name, website, postal code or description applies it; a decided report shows its decision and, for
// an applied correction, the value before and after. Everything the visitor typed is shown as text.
export const instant = false

const m = messages.admin.reports
// FR-052.2: a removal or privacy request's internal target is 7 days after receipt (the due date is the database's).
const target = (received: string) =>
  new Date(Date.parse(received) + 7 * 86_400_000).toISOString().slice(0, 10)
const today = () => new Date().toISOString().slice(0, 10)

/** A value as the editor reads it: a phone number in international format (geo-expansion ticket 06; stored in E.164). */
const shownValue = (field: string | null, value: string) =>
  field === "public_phone" ? phoneText(value, null) : value

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="grid gap-1">
      <dt className="t-label text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-line">{value || m.none}</dd>
    </div>
  )
}

export default async function ReportPage({
  params,
  searchParams,
}: PageProps<"/admin/reports/[id]">) {
  const { actor } = await staffPage()
  const id = z.uuid().safeParse((await params).id).data
  if (!id) notFound()
  const reports = await staffReports(appDb(), actor)
  if (!reports) redirect("/admin/mfa")
  // ponytail: the queue holds the waiting ones and the 50 latest decisions; an older decision is a 404 here.
  const report = reports.find((r) => r.id === id)
  if (!report) notFound()
  const query = await searchParams
  const filter = countryParam.parse(query.country) // the queue's, to lead back to
  const kept = filter ? <input type="hidden" name="country" value={filter} /> : null
  const done =
    typeof query.done === "string" && Object.hasOwn(m.done, query.done) ? query.done : null
  const error =
    typeof query.error === "string" && Object.hasOwn(m.errors, query.error) ? query.error : null
  const evidence = safeExternalUrl(report.evidenceUrl)
  const applies =
    report.kind === "correction" && !!report.field && APPLIED_FIELDS.includes(report.field)
  // Geo-expansion 01 (ADR-0012 §6): a postal code the gazetteer does not confirm is the editor's to check.
  const warnings =
    applies &&
    report.field === "postal_code" &&
    report.status === "pending" &&
    report.suggestedValue
      ? ((await listingWarnings(appDb(), actor, report.shopId, report.suggestedValue)) ?? [])
      : []

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href={keepCountry("/admin/reports", filter)} className={backLink}>
        {m.back}
      </Link>
      <h1 className="t-h1 mt-4 break-words">{report.shopName}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-muted-foreground">
        <ReviewBadge status={report.status} />
        <span>{format(m.received, { date: report.createdAt.slice(0, 10) })}</span>
        {report.dueOn && report.status === "pending" ? (
          <span className="font-semibold text-foreground">
            {format(m.target, { date: report.dueOn, target: target(report.createdAt) })}
            {target(report.createdAt) < today() ? ` · ${m.overdue}` : null}
          </span>
        ) : null}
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
        <section aria-label={reportKindLine(report)} className={cn(panel, "p-6")}>
          <p className="font-semibold">{reportKindLine(report)}</p>
          <dl className="mt-5 grid gap-5">
            {report.kind === "correction" ? (
              <Field
                label={m.suggested}
                value={report.suggestedValue && shownValue(report.field, report.suggestedValue)}
              />
            ) : null}
            <div className="grid gap-1">
              <dt className="t-label text-muted-foreground">{m.evidence}</dt>
              <dd className="break-words">
                {evidence ? (
                  <a
                    href={evidence}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn("text-link", underlineLink)}
                  >
                    {report.evidenceUrl}
                  </a>
                ) : (
                  (report.evidenceUrl ?? m.none)
                )}
              </dd>
            </div>
            <Field label={m.details} value={report.details} />
          </dl>
          {warnings.includes("postal_unconfirmed") ? (
            <p className={cn(band, "mt-5")}>{m.postalUnconfirmed}</p>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
            <Link href={`/shops/${report.shopSlug}`} className={cn("text-link", underlineLink)}>
              {m.viewProfile}
            </Link>
            <Link
              href={`/admin/listings/${report.shopId}`}
              className={cn("text-link", underlineLink)}
            >
              {m.openListing}
            </Link>
          </div>
        </section>

        {report.kind === "removal_privacy" && report.status === "pending" ? (
          <section aria-labelledby="hide-title" className={cn(panel, "grid gap-3 p-6")}>
            <h2 id="hide-title" className="t-h3">
              {m.hideTitle}
            </h2>
            <p className="text-(length:--fs-small)">{m.wantsNotice}</p>
            {report.suppressedAt ? (
              <p className="font-semibold">
                {format(m.hidden, { date: report.suppressedAt.slice(0, 10) })}
              </p>
            ) : (
              <form action={hideListingAction} className="grid justify-items-start gap-3">
                <input type="hidden" name="report" value={report.id} />
                {kept}
                <input type="hidden" name="shop" value={report.shopId} />
                <p className="text-(length:--fs-small)">{m.hideHelp}</p>
                <Button type="submit" variant="destructive">
                  {m.hide}
                </Button>
              </form>
            )}
          </section>
        ) : null}

        <section aria-labelledby="decision-title" className={cn(panel, "p-6")}>
          <h2 id="decision-title" className="t-h3">
            {m.decisionTitle}
          </h2>
          {report.status === "pending" ? (
            <>
              <p className="mt-2 text-(length:--fs-small)">
                {report.kind === "removal_privacy"
                  ? report.field === "other"
                    ? m.removalOther
                    : report.field
                      ? format(m.removalDetail, { detail: fieldLabel(report.field) })
                      : m.removalApplies
                  : !applies
                    ? m.acknowledges
                    : CONTACT_FIELDS.includes(report.field ?? "")
                      ? m.appliesContact
                      : m.applies}
              </p>
              {report.kind === "removal_privacy" && report.listingValue !== null ? (
                <p className="mt-2 text-(length:--fs-small) break-words">
                  {format(m.listingValue, { value: shownValue(report.field, report.listingValue) })}
                </p>
              ) : null}
              <form action={decideReportAction} className="mt-5 grid gap-5">
                <input type="hidden" name="report" value={report.id} />
                {kept}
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
                {report.kind === "removal_privacy" && report.field === "description" ? (
                  // Ticket 92: the description without the personal data (empty removes it), and what that removes.
                  <>
                    <div className="grid gap-2">
                      <Label htmlFor="replacement">{m.replacementLabel}</Label>
                      <Textarea
                        id="replacement"
                        name="replacement"
                        maxLength={1000}
                        rows={4}
                        defaultValue={report.listingValue ?? ""}
                        aria-describedby="replacement-help"
                      />
                      <p id="replacement-help" className="t-caption">
                        {m.replacementHelp}
                      </p>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="erase">{m.eraseLabel}</Label>
                      <Textarea
                        id="erase"
                        name="erase"
                        maxLength={2100}
                        rows={3}
                        aria-describedby="erase-help"
                      />
                      <p id="erase-help" className="t-caption">
                        {m.eraseHelp}
                      </p>
                    </div>
                  </>
                ) : null}
                {report.kind === "removal_privacy" && report.field === "other" ? (
                  // Ticket 92 follow-up: other personal data, named one per line, and the town-only choice.
                  <>
                    <div className="grid gap-2">
                      <Label htmlFor="erase">{m.otherEraseLabel}</Label>
                      <Textarea
                        id="erase"
                        name="erase"
                        maxLength={2100}
                        rows={3}
                        aria-describedby="other-erase-help"
                      />
                      <p id="other-erase-help" className="t-caption">
                        {m.otherEraseHelp}
                      </p>
                    </div>
                    <div className="grid gap-1">
                      <Label className={checkboxLabel}>
                        <Checkbox name="coarsen" value="on" aria-describedby="coarsen-help" />
                        {m.coarsenLabel}
                      </Label>
                      <p id="coarsen-help" className="t-caption">
                        {m.coarsenHelp}
                      </p>
                    </div>
                  </>
                ) : null}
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
                  status: messages.admin.nominations.status[report.status],
                  date: report.decidedAt?.slice(0, 10) ?? "",
                  reason: report.reason ?? "",
                })}
              </p>
              {report.field && report.after !== null ? (
                <p className="break-words">
                  {format(m.revision, {
                    field: fieldLabel(report.field),
                    before: report.before ? shownValue(report.field, report.before) : m.none,
                    after: shownValue(report.field, report.after),
                  })}
                </p>
              ) : null}
              {report.kind === "removal_privacy" ? (
                <form action={resendNoticeAction}>
                  <input type="hidden" name="report" value={report.id} />
                  {kept}
                  <Button type="submit" variant="secondary">
                    {m.resend}
                  </Button>
                </form>
              ) : null}
              {report.note ? (
                <p className="text-(length:--fs-small) break-words whitespace-pre-line text-muted-foreground">
                  {format(m.note, { note: report.note })}
                </p>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
