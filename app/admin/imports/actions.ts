"use server"

import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { appDb, publicDb } from "@/lib/db/pool"
import { getFacetOptions } from "@/lib/discovery/facets"
import { FACETS } from "@/lib/discovery/query"
import { readGazetteer } from "@/lib/gazetteer"
import {
  IMPORT_FIELDS,
  MAX_COLUMNS,
  SOURCE_FIELDS,
  type FileProblem,
  type ImportField,
  type Mapping,
  type SourceField,
} from "@/lib/imports/fields"
import { previewImport, type Preview } from "@/lib/imports/preview"
import { readSource } from "@/lib/imports/rows"

// Ticket 52 (FR-036): the import's dry run. It reads the staff decision itself (Proxy and the page are not trusted
// here); the database checks the editor's role and stepped-up session again. Nothing is written, so nothing is audited.

export type PreviewState = {
  status: "idle" | "checked" | "unavailable"
  /** The source fields that break their rule. */
  invalidSource: SourceField[]
  file?: FileProblem
  preview?: Preview
}

const file = z.instanceof(File).optional()
/** The header row the mapping was chosen for, so it is never applied to another file's columns. */
const headerRow = z.string().max(110_000).optional() // 50 columns of up to 2,048 characters, as JSON
const column = z
  .union([
    z.literal(""),
    z.coerce
      .number()
      .int()
      .min(0)
      .max(MAX_COLUMNS - 1),
  ])
  .optional()
const columns = z.object(
  Object.fromEntries(IMPORT_FIELDS.map((f) => [f, column])) as Record<ImportField, typeof column>,
)

/** Today in Belgium, YYYY-MM-DD: data obtained today is never "later". */
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date())

export async function checkImport(_: PreviewState, data: FormData): Promise<PreviewState> {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const { invalid } = readSource(
    Object.fromEntries(SOURCE_FIELDS.map((f) => [f, data.get(f) ?? undefined])),
    today(),
  )
  // Apart, so a mapping that does not parse never drops the file.
  const input = {
    file: file.safeParse(data.get("file") ?? undefined).data,
    headers: headerRow.safeParse(data.get("headers") ?? undefined).data,
  }
  const picked = columns.safeParse(
    Object.fromEntries(IMPORT_FIELDS.map((f) => [f, data.get(`map.${f}`) ?? undefined])),
  ).data
  const bytes = input.file ? new Uint8Array(await input.file.arrayBuffer()) : new Uint8Array()
  const chosen = (headers: string[]): Mapping | null =>
    picked && input.headers === JSON.stringify(headers)
      ? (Object.fromEntries(
          IMPORT_FIELDS.map((f) => {
            const value = picked[f]
            return [f, typeof value === "number" && value < headers.length ? value : null]
          }),
        ) as Mapping)
      : null
  let preview: Awaited<ReturnType<typeof previewImport>>
  try {
    const [facets, places] = await Promise.all([getFacetOptions(), readGazetteer(publicDb())])
    if (!places) return { status: "unavailable", invalidSource: invalid }
    const terms = new Map(
      FACETS.flatMap((f) =>
        facets[f].flatMap((o) => o.members.map((t) => [t.id, t.label] as const)),
      ),
    )
    preview = await previewImport(appDb(), { userId: user.id, sessionToken }, bytes, chosen, {
      places,
      terms,
    })
  } catch (error) {
    // The error's kind and code only: a database message can echo a row's value.
    const { name, code } = error as { name?: string; code?: string }
    console.error("Import check failed:", name ?? "error", code ?? "no code")
    return { status: "unavailable", invalidSource: invalid }
  }
  if (!preview) redirect("/admin/mfa")
  if (!("headers" in preview))
    return { status: "checked", invalidSource: invalid, file: preview.problem }
  return { status: "checked", invalidSource: invalid, preview }
}
