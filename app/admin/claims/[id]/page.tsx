import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"

import { ReviewBadge } from "@/components/admin/review-badge"
import { AlertBanner } from "@/components/brand/alert-banner"
import { MarkdownBody } from "@/components/editorial/markdown"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { staffPage } from "@/lib/auth/staff"
import { readEvidenceGuidance } from "@/lib/claim-evidence"
import { countryNames } from "@/lib/countries"
import { countryParam, keepCountry } from "@/lib/country-filter"
import { staffClaims } from "@/lib/claims"
import { phoneText } from "@/lib/shops/phone"
import { staffClaimDocuments } from "@/lib/claim-documents"
import { appDb, publicDb } from "@/lib/db/pool"
import { format, messages } from "@/lib/messages"
import { staffRecordCountries } from "@/lib/record-countries"
import { backLink, band, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

import { decideClaimAction } from "../actions"

// Ticket 39 (FR-025, FR-029, FR-024): one claim with the full picture: the claimant's role and signals (none of them
// approves), their notes, the listing's current owner and every other claim on it, then the decision: approve as the
// one owner (over an existing owner only with an override reason) or reject, with a reason and an optional internal
// note. Everything the claimant typed is shown as text. Geo-expansion ticket 08: the written evidence guidance for the
// listing's country (docs/operations/CLAIM-EVIDENCE.md).
export const instant = false

const guidance = readEvidenceGuidance()

const m = messages.admin.claims
const roles = messages.claim.roles

function Reason({
  id,
  name,
  label,
  help,
  required = false,
  max,
}: {
  id: string
  name: string
  label: string
  help: string
  required?: boolean
  max: number
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        name={name}
        required={required}
        minLength={required ? 3 : undefined}
        maxLength={max}
        rows={3}
        aria-describedby={`${id}-help`}
      />
      <p id={`${id}-help`} className="t-caption">
        {help}
      </p>
    </div>
  )
}

export default async function ClaimPage({ params, searchParams }: PageProps<"/admin/claims/[id]">) {
  const { actor } = await staffPage()
  const id = z.uuid().safeParse((await params).id).data
  if (!id) notFound()
  const claims = await staffClaims(appDb(), actor)
  if (!claims) redirect("/admin/mfa")
  // ponytail: the queue holds the waiting claims and the 50 latest decisions; an older decision's page is a 404.
  const claim = claims.find((c) => c.id === id)
  const documents = claim ? await staffClaimDocuments(appDb(), actor, claim.id) : null
  if (!claim) notFound()
  const others = claims.filter((c) => c.shopId === claim.shopId && c.id !== claim.id)
  const [countries, names] = await Promise.all([
    staffRecordCountries(appDb(), actor, [claim.shopId]),
    countryNames(publicDb()),
  ])
  if (!countries) redirect("/admin/mfa")
  const code = countries.get(claim.shopId)?.[0]
  const country = (code && names.get(code)) ?? code ?? ""
  const section = code ? guidance.countries.get(code) : undefined
  const query = await searchParams
  const filter = countryParam.parse(query.country) // the queue's, to lead back to
  const done =
    typeof query.done === "string" && Object.hasOwn(m.done, query.done) ? query.done : null
  const error =
    typeof query.error === "string" && Object.hasOwn(m.errors, query.error) ? query.error : null
  const owners = claim.owners.join(", ")
  const signals = [
    claim.domainEmail ? m.domainEmail : m.noDomainEmail,
    claim.callback && claim.publicPhone
      ? format(m.callback, { phone: phoneText(claim.publicPhone, null) }) // stored in E.164 (ticket 06)
      : null,
    claim.otherEvidence ? m.other : null,
  ].filter((s): s is string => s !== null)

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href={keepCountry("/admin/claims", filter)} className={backLink}>
        {m.back}
      </Link>
      <h1 className="t-h1 mt-4 break-words">{claim.shopName}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-muted-foreground">
        <ReviewBadge status={claim.status} />
        <span className="break-all">
          {format(m.requested, { date: claim.createdAt.slice(0, 10), claimant: claim.claimant })}
        </span>
      </div>
      <p className="mt-2">
        <Link href={`/shops/${claim.shopSlug}`} className={cn("text-link", underlineLink)}>
          {m.viewProfile}
        </Link>
      </p>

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
        <section aria-labelledby="claim-signals" className={cn(panel, "grid gap-4 p-6")}>
          <p>{format(m.roleLine, { role: roles[claim.role] })}</p>
          <div>
            <h2 id="claim-signals" className="font-semibold">
              {m.signalsTitle}
            </h2>
            <p className="t-caption">{m.signalsHelp}</p>
            <ul className="mt-2 grid list-disc gap-1 pl-5">
              {signals.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="font-semibold">{m.notesTitle}</h2>
            <p className="mt-1 break-words whitespace-pre-line">{claim.notes ?? m.notesNone}</p>
          </div>
          {/* Ticket 53: the claimant's private documents, each through a signed five-minute link. */}
          <div>
            <h2 className="font-semibold">{m.documentsTitle}</h2>
            <p className="t-caption">{m.documentsHelp}</p>
            {documents?.length ? (
              <ul className="mt-2 grid gap-1">
                {documents.map((doc) => (
                  <li key={doc.id}>
                    {doc.href ? (
                      <a href={doc.href} className={underlineLink} rel="noreferrer">
                        {format(m.documentOpen, { name: doc.fileName })}
                      </a>
                    ) : (
                      // Ticket 98: a PDF kept as sent before scanning existed is never opened.
                      <span className="text-muted-foreground">
                        {format(m.documentUnchecked, { name: doc.fileName })}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1">{m.documentsNone}</p>
            )}
          </div>
        </section>

        <section aria-labelledby="claim-evidence" className={cn(panel, "p-6")}>
          <h2 id="claim-evidence" className="t-h3">
            {format(m.evidenceTitle, { country })}
          </h2>
          {section ? (
            <MarkdownBody tokens={section} />
          ) : (
            <p className="mt-4">{format(m.evidenceNone, { country })}</p>
          )}
          <h3 className="mt-8 font-semibold">{m.evidenceEvery}</h3>
          <MarkdownBody tokens={guidance.general} />
        </section>

        <section aria-labelledby="claim-owner" className={cn(panel, "grid gap-3 p-6")}>
          <h2 id="claim-owner" className="t-h3">
            {m.ownersTitle}
          </h2>
          <p className="break-all">{owners ? format(m.owners, { owners }) : m.noOwners}</p>
          {others.length ? (
            <div>
              <h3 className="font-semibold">{m.otherClaims}</h3>
              <ul className="mt-2 grid gap-2">
                {others.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-center gap-2">
                    <ReviewBadge status={o.status} />
                    <Link
                      href={keepCountry(`/admin/claims/${o.id}`, filter)}
                      className={cn("break-all text-link", underlineLink)}
                    >
                      {o.claimant}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="decision-title" className={cn(panel, "p-6")}>
          <h2 id="decision-title" className="t-h3">
            {m.decisionTitle}
          </h2>
          {claim.status === "pending" ? (
            <>
              <p className="mt-2 text-(length:--fs-small)">{m.decisionHelp}</p>
              <form action={decideClaimAction} className="mt-5 grid gap-5">
                <input type="hidden" name="claim" value={claim.id} />
                {filter ? <input type="hidden" name="country" value={filter} /> : null}
                <Reason
                  id="reason"
                  name="reason"
                  label={m.reasonLabel}
                  help={m.reasonHelp}
                  required
                  max={500}
                />
                <Reason id="note" name="note" label={m.noteLabel} help={m.noteHelp} max={2000} />
                {owners ? (
                  <Reason
                    id="override"
                    name="override"
                    label={m.overrideLabel}
                    help={format(m.overrideHelp, { owners })}
                    max={500}
                  />
                ) : null}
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
            <div className="mt-3 grid gap-2">
              <p className="break-words">
                {format(m.decided, {
                  status: m.status[claim.status],
                  date: claim.decidedAt?.slice(0, 10) ?? "",
                  reason: claim.reason ?? "",
                })}
              </p>
              {claim.endedAt ? <p>{m.endedBadge}</p> : null}
              {claim.override ? (
                <p className="break-words">{format(m.override, { override: claim.override })}</p>
              ) : null}
              {claim.note ? (
                <p className="text-(length:--fs-small) break-words whitespace-pre-line text-muted-foreground">
                  {format(m.note, { note: claim.note })}
                </p>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
