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
  IMPORT_FIELDS,
  MAX_BYTES,
  SOURCE_FIELDS,
  SOURCE_TYPES,
  type FileProblem,
  type SourceField,
} from "@/lib/imports/fields"
import type { PreviewRow } from "@/lib/imports/preview"
import { format } from "@/lib/message-format"
import { cardTitle, panel } from "@/lib/surface"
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
  if (!row.problems.length && !row.candidates.length) return <span>{m.ready}</span>
  return (
    <ul className="grid gap-1">
      {row.problems.map((p, i) => (
        <li key={i} className="text-destructive">
          {format(m.problems[p.code], { field: m.fields[p.field], ...p.params })}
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
    </ul>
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
    const form = new FormData(event.currentTarget)
    const file = form.get("file")
    const big = file instanceof File && file.size > MAX_BYTES
    setTooBig(big)
    if (!big) startTransition(() => action(form))
  }
  const fileProblem: FileProblem | undefined = tooBig ? "size" : state.file
  const preview = tooBig ? undefined : state.preview
  const rows = preview?.rows ?? []
  const problems = rows.filter((r) => r.problems.length).length
  const duplicates = rows.filter((r) => !r.problems.length && r.candidates.length).length
  return (
    <>
      <form onSubmit={submit} className="mt-8 grid gap-8" aria-busy={pending || undefined}>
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

          <Button type="submit" disabled={pending} className="justify-self-start">
            {pending ? m.pending : m.submit}
          </Button>
          {state.status === "unavailable" ? <AlertBanner>{m.unavailable}</AlertBanner> : null}
        </div>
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
                {rows.map((row) => (
                  <TableRow key={row.n}>
                    <TableCell>{row.n}</TableCell>
                    <TableCell className="max-w-60 break-words whitespace-normal">
                      {row.values.name ?? <NotGiven />}
                    </TableCell>
                    <TableCell className="max-w-40 break-words whitespace-normal">
                      {row.values.place ?? <NotGiven />}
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
