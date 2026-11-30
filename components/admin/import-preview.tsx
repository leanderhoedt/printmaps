"use client"

import { startTransition, useActionState, useState, type FormEvent } from "react"

import { checkImport, type PreviewState } from "@/app/admin/imports/actions"
import { AlertBanner } from "@/components/brand/alert-banner"
import { FormField } from "@/components/forms/form-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import {
  CHOICES,
  IMPORT_FIELDS,
  MAX_BYTES,
  SOURCE_FIELDS,
  SOURCE_TYPES,
  type FileProblem,
  type SourceField,
} from "@/lib/imports/fields"
import type { Applied } from "@/lib/imports/batches"
import type { PreviewRow } from "@/lib/imports/preview"
import { format } from "@/lib/message-format"
import { band, cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"
import adminMessages from "@/messages/en/admin.json"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { admin: adminMessages }

/*
 * Ticket 52 (FR-036): the import's dry run. The editor names the source, chooses a file and checks it; the server reads
 * every row (app/admin/imports/actions.ts) and this shows what it found: the columns it read, then each row with the
 * values it read (as text, never run) and its result: ready, its problems, or the listings it may duplicate. The form
 * is sent by hand, not reset after an answer, so the file and the source stay for a check with other columns.
 */
const m = messages.admin.imports
const LONG: SourceField[] = ["acquisition", "attribution", "allowedUse"]
const SHOWN = IMPORT_FIELDS.filter((f) => f !== "name" && f !== "place")
// The results table sits after the form; its decision selects belong to it by this id.
const FORM = "import-form"
const DECIDE = /^decide\.(\d+)$/

function SourceInput({ field, invalid }: { field: SourceField; invalid: boolean }) {
  const hint =
    field in m.sourceHints ? m.sourceHints[field as keyof typeof m.sourceHints] : undefined
  return (
    <FormField
      id={`source-${field}`}
      label={m.source[field]}
      hint={hint}
      error={invalid ? m.sourceErrors[field] : undefined}
    >
      {(aria) =>
        field === "type" ? (
          <NativeSelect {...aria} name={field} required defaultValue="" className="w-full">
            <NativeSelectOption value="" disabled>
              {m.source.type}
            </NativeSelectOption>
            {SOURCE_TYPES.map((t) => (
              <NativeSelectOption key={t} value={t}>
                {m.types[t]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : LONG.includes(field) ? (
          <Textarea {...aria} name={field} required rows={2} maxLength={2000} />
        ) : (
          <Input
            {...aria}
            name={field}
            type={field === "captured" ? "date" : field === "url" ? "url" : "text"}
            required={field !== "url"}
            maxLength={field === "url" ? 2048 : 200}
          />
        )
      }
    </FormField>
  )
}

function Result({ row }: { row: PreviewRow }) {
  if (!row.problems.length && !row.seen && !row.warnings.length) return <span>{m.ready}</span>
  return (
    <ul className="grid gap-1">
      {row.problems.map((p, i) => (
        <li key={i} className="text-destructive">
          {format(m.problems[p.code], { field: m.fields[p.field], ...p.params })}
        </li>
      ))}
      {/* Geo-expansion 01 (ADR-0012 §4, §6): imported all the same, but the editor checks it before deciding. */}
      {row.warnings.map((w) => (
        <li key={w.code} className={band}>
          {format(m.warnings[w.code], w.params)}
        </li>
      ))}
      {row.candidates.map((c) => (
        <li key={c.id}>
          {format(m.duplicate, {
            listing: c.name,
            status: messages.admin.listings.status[c.status],
            reasons: c.reasons.map((r) => messages.admin.nominations.reasons[r]).join(", "),
          })}
        </li>
      ))}
      {/* Ticket 95: an earlier row of the same file, why, and where the two disagree. */}
      {row.fileMatches.map((f) => (
        <li key={f.n}>
          {format(m.fileMatch, {
            row: f.n,
            reasons: f.reasons.map((r) => m.fileReasons[r]).join(", "),
          })}
          {f.differs.length
            ? ` ${format(m.differs, { fields: f.differs.map((d) => m.fields[d]).join(", ") })}`
            : null}
        </li>
      ))}
      {/* FR-022: a possible duplicate is imported only when the editor says what it is; nothing is merged. The form
          sends each choice with what the preview showed (`data-seen`), as one field. */}
      {row.seen && !row.problems.length ? (
        <li className="mt-2 grid gap-2">
          <Label htmlFor={`decide-${row.n}`}>{format(m.decideLabel, { n: row.n })}</Label>
          <NativeSelect
            id={`decide-${row.n}`}
            name={`decide.${row.n}`}
            form={FORM}
            data-seen={row.seen}
            defaultValue="skip"
            className="w-full"
          >
            {CHOICES.map((d) => (
              <NativeSelectOption key={d} value={d}>
                {m.decisions[d]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </li>
      ) : null}
    </ul>
  )
}

/** What an approval did (ticket 57): the drafts made, the rows skipped and why. */
function AppliedNotice({ applied }: { applied: Applied }) {
  const counts = new Map<string, number>()
  for (const s of applied.skipped) counts.set(s.reason, (counts.get(s.reason) ?? 0) + 1)
  const reasons = [...counts].map(([reason, n]) =>
    format(m.skippedReason, {
      n,
      reason: m.skippedReasons[reason as keyof typeof m.skippedReasons],
    }),
  )
  return (
    <div role="status" className={cn(panel, "grid gap-2 p-6")}>
      {applied.repeated ? <p>{m.repeated}</p> : null}
      <p className="font-semibold">{format(m.applied, { created: applied.created })}</p>
      {reasons.length || applied.unread ? (
        <ul className="grid gap-1 text-(length:--fs-small)">
          {reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
          {applied.unread ? <li>{format(m.unread, { n: applied.unread })}</li> : null}
        </ul>
      ) : null}
      <p className="text-(length:--fs-small)">{m.appliedNext}</p>
    </div>
  )
}

const NotGiven = () => <span className="text-muted-foreground">{m.notGiven}</span>

export function ImportPreview() {
  const [state, action, pending] = useActionState(checkImport, {
    status: "idle",
    invalidSource: [],
  } as PreviewState)
  // A file over the limit never reaches the server, which would refuse its size before reading it (1 MB).
  const [tooBig, setTooBig] = useState(false)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    // With the button pressed (`intent`: check, or apply for ticket 57).
    const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter)
    // Ticket 95: the decisions as one compact field, so a file near the limit with many possible duplicates still
    // fits the action's 1 MB. ponytail: thousands of rows decided by hand beside a 900 KB file can pass it; split it.
    const decisions: Record<string, [string, string]> = {}
    const skipped: string[] = []
    for (const select of event.currentTarget.elements) {
      if (!(select instanceof HTMLSelectElement)) continue
      const n = DECIDE.exec(select.name)?.[1]
      if (!n) continue
      form.delete(select.name)
      if (select.value === "skip") skipped.push(n)
      else decisions[n] = [select.value, select.dataset.seen ?? ""]
    }
    form.set("decisions", JSON.stringify(decisions))
    form.set("skipped", skipped.join(","))
    const file = form.get("file")
    const big = file instanceof File && file.size > MAX_BYTES
    setTooBig(big)
    if (!big) startTransition(() => action(form))
  }
  const fileProblem: FileProblem | undefined = tooBig ? "size" : state.file
  const preview = tooBig ? undefined : state.preview
  const rows = preview?.rows ?? []
  const problems = rows.filter((r) => r.problems.length).length
  const duplicates = rows.filter((r) => !r.problems.length && r.seen).length
  return (
    <>
      {/* Ticket 64 F3: before the script loads, a submit posts (the source fields never go into the URL). */}
      <form
        id={FORM}
        method="post"
        encType="multipart/form-data"
        onSubmit={submit}
        className="mt-8 grid gap-8"
        aria-busy={pending || undefined}
      >
        <fieldset className={cn(panel, "grid gap-4 p-6")}>
          <legend className={cardTitle}>{m.sourceTitle}</legend>
          <p className="max-w-reading text-(length:--fs-small)">{m.sourceHelp}</p>
          <div className="grid gap-4 md:grid-cols-2">
            {SOURCE_FIELDS.map((field) => (
              <SourceInput
                key={field}
                field={field}
                invalid={state.invalidSource.includes(field)}
              />
            ))}
          </div>
        </fieldset>

        <div className={cn(panel, "grid gap-4 p-6")}>
          <div className="max-w-reading">
            <FormField
              id="import-file"
              label={m.fileLabel}
              hint={m.fileHelp}
              error={fileProblem ? m.fileErrors[fileProblem] : undefined}
            >
              {(aria) => (
                <Input {...aria} name="file" type="file" accept=".csv,text/csv" required />
              )}
            </FormField>
          </div>

          {preview ? (
            <fieldset className="grid gap-4 border-t border-line pt-4">
              <legend className="font-semibold">{m.mappingTitle}</legend>
              <p className="max-w-reading text-(length:--fs-small)">{m.mappingHelp}</p>
              {preview.missingColumns ? <AlertBanner>{m.columnsMissing}</AlertBanner> : null}
              <input type="hidden" name="headers" value={JSON.stringify(preview.headers)} />
              {/* A new answer is a new set of choices: keyed by its columns, each select starts from them. */}
              <div
                key={JSON.stringify([preview.headers, preview.mapping])}
                className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
              >
                {IMPORT_FIELDS.map((field) => (
                  <div key={field} className="grid gap-2">
                    <Label htmlFor={`map-${field}`}>{m.fields[field]}</Label>
                    <NativeSelect
                      id={`map-${field}`}
                      name={`map.${field}`}
                      defaultValue={preview.mapping[field] ?? ""}
                      className="w-full"
                    >
                      <NativeSelectOption value="">{m.notMapped}</NativeSelectOption>
                      {preview.headers.map((header, i) => (
                        <NativeSelectOption key={i} value={i}>
                          {header || `#${i + 1}`}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </div>
                ))}
              </div>
            </fieldset>
          ) : null}

          <Button
            type="submit"
            name="intent"
            value="check"
            disabled={pending}
            className="justify-self-start"
          >
            {pending ? m.pending : m.submit}
          </Button>
          {state.status === "unavailable" ? <AlertBanner>{m.unavailable}</AlertBanner> : null}
        </div>
        {/* Ticket 57: the checked file's ready rows (and any possible duplicate marked below) become private drafts. */}
        {preview && !preview.missingColumns && rows.length > problems ? (
          <div className={cn(panel, "grid gap-3 p-6")}>
            <input type="hidden" name="fileSha256" value={preview.fileSha256} />
            {/* The columns and the check this approval is for: a mapping changed since needs a new check. */}
            <input type="hidden" name="checkedMapping" value={JSON.stringify(preview.mapping)} />
            <input type="hidden" name="checkedAt" value={preview.checkedAt} />
            <p className="max-w-reading">{m.applyHelp}</p>
            <Button
              type="submit"
              name="intent"
              value="apply"
              variant="secondary"
              disabled={pending}
              className="justify-self-start"
            >
              {m.applySubmit}
            </Button>
          </div>
        ) : null}
        {/* An approval that did not run says why, with or without a preview on screen. */}
        {state.applyProblem ? (
          <AlertBanner>{m.applyProblems[state.applyProblem]}</AlertBanner>
        ) : null}
        {state.applied ? <AppliedNotice applied={state.applied} /> : null}
      </form>

      {/* The summary is announced when an answer arrives (a status); the table holds the detail. */}
      <section aria-labelledby="results-title" className="mt-10">
        {preview && !preview.missingColumns ? (
          <>
            <h2 id="results-title" className="t-h3">
              {m.resultsTitle}
            </h2>
            <p className="mt-2" role="status">
              {format(m.summary, {
                rows: rows.length,
                ready: rows.length - problems - duplicates,
                problems,
                duplicates,
              })}{" "}
              {m.nothingWritten}
            </p>
            {/* ponytail: every row is drawn (up to 5,000); page it if a batch that size feels slow. */}
            <Table className="mt-4" scrollLabel={m.tableLabel}>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{m.table.row}</TableHead>
                  <TableHead scope="col">{m.table.name}</TableHead>
                  <TableHead scope="col">{m.table.place}</TableHead>
                  <TableHead scope="col">{m.table.values}</TableHead>
                  <TableHead scope="col">{m.table.result}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {/* Keyed by the check too: a new check starts every decision again at "skip". */}
                {rows.map((row) => (
                  <TableRow key={`${preview.checkedAt}:${row.n}`}>
                    <TableCell>{row.n}</TableCell>
                    <TableCell className="max-w-60 break-words whitespace-normal">
                      {row.values.name ?? <NotGiven />}
                    </TableCell>
                    <TableCell className="max-w-40 break-words whitespace-normal">
                      {row.values.place ?? <NotGiven />}
                      {/* Ticket 08: what the value was read as, so a shared name's country shows. */}
                      {row.resolved ? (
                        <span className="block t-caption text-muted-foreground">
                          {row.resolved}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="min-w-48 break-words whitespace-normal">
                      {/* What each other mapped column gave, so a wrong mapping shows. */}
                      {SHOWN.some((f) => row.values[f]) ? (
                        <dl className="grid gap-1">
                          {SHOWN.filter((f) => row.values[f]).map((f) => (
                            <div key={f}>
                              <dt className="inline font-semibold">{m.fields[f]}: </dt>
                              <dd className="inline">{row.values[f]}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <NotGiven />
                      )}
                    </TableCell>
                    <TableCell className="min-w-48 break-words whitespace-normal">
                      <Result row={row} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        ) : (
          <h2 id="results-title" className="sr-only">
            {m.resultsTitle}
          </h2>
        )}
      </section>
    </>
  )
}
