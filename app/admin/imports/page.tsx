import Link from "next/link"
import { redirect } from "next/navigation"

import { rollBackImport } from "@/app/admin/imports/actions"
import { CountryFilter } from "@/components/admin/country-filter"
import { ImportPreview } from "@/components/admin/import-preview"
import { AlertBanner } from "@/components/brand/alert-banner"
import { ConfirmSubmit } from "@/components/forms/confirm-submit"
import { FormField } from "@/components/forms/form-field"
import { Textarea } from "@/components/ui/textarea"
import { staffPage } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { staffImportBatches } from "@/lib/imports/batches"
import { format, messages } from "@/lib/messages"
import { filterByCountry } from "@/lib/record-countries"
import { formatDate } from "@/lib/shops/capability-labels"
import { backLink, band, cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 52 (FR-036, TEST-SEAMS S10): the import's dry run, for editors and admins with a stepped-up session (the
// admin shell). Ticket 57: approving a checked file's ready rows as drafts, and the batches with their rollback.
export const instant = false

const m = messages.admin.imports

export const metadata = { title: m.title }

export default async function ImportsPage({ searchParams }: PageProps<"/admin/imports">) {
  const { actor } = await staffPage()
  const all = await staffImportBatches(appDb(), actor)
  const { done, error, country } = await searchParams
  const view = all && (await filterByCountry(actor, all, (b) => b.id, country))
  if (!view) redirect("/admin/mfa")
  const batches = view.shown
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="mt-4 max-w-reading">{m.lede}</p>
      {done === "rolled_back" ? (
        <p role="status" className={cn(band, "mt-6 max-w-reading")}>
          {m.rolledBack}
        </p>
      ) : null}
      {error === "gone" || error === "invalid" ? (
        <div className="mt-6 max-w-reading">
          <AlertBanner>{error === "gone" ? m.rollbackGone : m.rollbackInvalid}</AlertBanner>
        </div>
      ) : null}
      <ImportPreview />

      <section aria-labelledby="batches-title" className="mt-14 section-head">
        <h2 id="batches-title" className="t-h2">
          {m.batchesTitle}
        </h2>
        <CountryFilter
          path="/admin/imports"
          view={view}
          note={messages.admin.countryFilter.batches}
        />
        {batches.length ? (
          <ul className="mt-6 grid gap-4">
            {batches.map((b) => (
              <li key={b.id} className={cn(panel, "grid gap-3 p-6")}>
                <p className={cn(cardTitle, "break-words")}>
                  {format(m.batchLine, {
                    date: formatDate(b.createdAt.slice(0, 10)),
                    source: b.source,
                    licence: b.licence,
                    captured: formatDate(b.captured),
                    created: b.created,
                    skipped: b.skipped,
                  })}
                  {b.decided ? ` · ${format(m.decidedLine, { n: b.decided })}` : null}
                </p>
                {b.rolledBackAt ? (
                  <>
                    <p>
                      {format(m.rolledBackLine, {
                        date: formatDate(b.rolledBackAt.slice(0, 10)),
                        deleted: b.deleted ?? 0,
                        suppressed: b.suppressed ?? 0,
                      })}
                    </p>
                    {b.kept.length ? (
                      <div>
                        <p className="text-(length:--fs-small)">{m.keptTitle}</p>
                        <ul className="mt-1 grid gap-1">
                          {b.kept.map((k) => (
                            <li key={k.id}>
                              <Link href={`/admin/listings/${k.id}`} className={underlineLink}>
                                {k.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </>
                ) : b.created ? (
                  <form
                    id={`rollback-${b.id}`}
                    action={rollBackImport}
                    className="grid max-w-reading gap-3"
                  >
                    <input type="hidden" name="batch" value={b.id} />
                    {view.selected ? (
                      <input type="hidden" name="country" value={view.selected} />
                    ) : null}
                    <FormField id={`rollback-${b.id}-reason`} label={m.rollbackReason}>
                      {(aria) => (
                        <Textarea
                          {...aria}
                          name="reason"
                          required
                          minLength={3}
                          maxLength={500}
                          rows={2}
                        />
                      )}
                    </FormField>
                    <ConfirmSubmit
                      form={`rollback-${b.id}`}
                      label={m.rollbackSubmit}
                      title={m.rollbackTitle}
                      body={m.rollbackBody}
                      confirm={m.rollbackConfirm}
                      cancel={m.cancel}
                    />
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-muted-foreground">{m.batchesEmpty}</p>
        )}
      </section>
    </main>
  )
}
