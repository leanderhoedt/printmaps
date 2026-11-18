"use server"

import { revalidatePath, updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { appDb, publicDb } from "@/lib/db/pool"
import { getFacetOptions } from "@/lib/discovery/facets"
import { FACETS } from "@/lib/discovery/query"
import { readGazetteer } from "@/lib/gazetteer"
import {
  CHOICES,
  IMPORT_FIELDS,
  MAX_COLUMNS,
  MAX_ROWS,
  SOURCE_FIELDS,
  type FileProblem,
  type ImportField,
  type Mapping,
  type SourceField,
} from "@/lib/imports/fields"
import { applyImport, rollbackImport, type Applied, type Decision } from "@/lib/imports/batches"
import { previewImport, type Preview } from "@/lib/imports/preview"
import { publicTags } from "@/lib/listings"
import { readSource } from "@/lib/imports/rows"
import { report } from "@/lib/monitoring"

// Ticket 52 (FR-036): the import's dry run. It reads the staff decision itself (Proxy and the page are not trusted
// here); the database checks the editor's role and stepped-up session again. Nothing is written, so nothing is audited.

export type PreviewState = {
  status: "idle" | "checked" | "applied" | "unavailable"
  /** The source fields that break their rule. */
  invalidSource: SourceField[]
  file?: FileProblem
  preview?: Preview
  /**
   * Ticket 57: why an approval did not run: an invalid source; a file or columns other than the ones checked (the
   * preview is checked again with the editor's columns); a batch of this check rolled back since (ticket 95).
   */
  applyProblem?: "source" | "changed" | "rolledBack"
  applied?: Applied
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

/**
 * Ticket 95: the editor's decisions on possible duplicates, as the form sends them (components/admin/
 * import-preview.tsx): `decisions` { "<row>": [choice, seen] } for the rows to import, `seen` being what the preview
 * showed for the row, and `skipped` the rows the editor left out ("4,9"). A row number the database was not sent is
 * ignored there. Decisions that do not parse decide nothing, so every possible duplicate is skipped.
 */
const decided = z.record(
  z.string().regex(/^\d{1,4}$/),
  z.tuple([z.enum(CHOICES).exclude(["skip"]), z.string().regex(/^[0-9a-f]{16}$/)]),
)
const skippedRows = z.string().regex(/^(\d{1,4}(,\d{1,4})*)?$/)
function readDecisions(data: FormData): Record<string, Decision> {
  let raw: unknown
  try {
    raw = JSON.parse(String(data.get("decisions") ?? "{}"))
  } catch {
    raw = null
  }
  const parsed = decided.safeParse(raw)
  const skipped = skippedRows.safeParse(data.get("skipped") ?? "")
  const decisions: Record<string, Decision> = {}
  if (parsed.success && Object.keys(parsed.data).length <= MAX_ROWS)
    for (const [n, [choice, seen]] of Object.entries(parsed.data)) decisions[n] = { choice, seen }
  // A skip wins over an import for the same row.
  if (skipped.success && skipped.data)
    for (const n of skipped.data.split(",").slice(0, MAX_ROWS)) decisions[n] = { choice: "skip" }
  return decisions
}

/** Today in Belgium, YYYY-MM-DD: data obtained today is never "later". */
const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date())

export async function checkImport(_: PreviewState, data: FormData): Promise<PreviewState> {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const source = readSource(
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
  const actor = { userId: user.id, sessionToken }
  // The work, apart from Next.js's redirect (thrown, so it stays out of the try): null when the session is refused.
  const run = async (): Promise<PreviewState | null> => {
    const [facets, places] = await Promise.all([getFacetOptions(), readGazetteer(publicDb())])
    if (!places) return { status: "unavailable", invalidSource: source.invalid }
    const context = {
      places,
      terms: new Map(
        FACETS.flatMap((f) =>
          facets[f].flatMap((o) => o.members.map((t) => [t.id, t.label] as const)),
        ),
      ),
    }
    // Ticket 57: approving imports the checked file's ready rows as private drafts, with the source on record.
    if (data.get("intent") === "apply") {
      if (!("source" in source))
        return { status: "checked", invalidSource: source.invalid, applyProblem: "source" }
      const decisions = readDecisions(data)
      const applied = await applyImport(
        appDb(),
        actor,
        {
          bytes,
          fileSha256: String(data.get("fileSha256") ?? ""),
          checkedAt: String(data.get("checkedAt") ?? ""),
          checkedMapping: String(data.get("checkedMapping") ?? ""),
          chosen,
          source: source.source,
          decisions,
        },
        context,
      )
      if (!applied) return null
      if (applied === "rolledBack")
        return { status: "checked", invalidSource: source.invalid, applyProblem: applied }
      if (applied === "changed") {
        // Checked again with the columns the editor chose, so they stay on screen with what they give now.
        const preview = await previewImport(appDb(), actor, bytes, chosen, context)
        if (!preview) return null
        return {
          status: "checked",
          invalidSource: source.invalid,
          applyProblem: "changed",
          ...("headers" in preview ? { preview } : { file: preview.problem }),
        }
      }
      revalidatePath("/admin/imports")
      return { status: "applied", invalidSource: [], applied }
    }
    const preview = await previewImport(appDb(), actor, bytes, chosen, context)
    if (!preview) return null
    if (!("headers" in preview))
      return { status: "checked", invalidSource: source.invalid, file: preview.problem }
    return { status: "checked", invalidSource: source.invalid, preview }
  }
  let state: PreviewState | null
  try {
    state = await run()
  } catch (error) {
    // The error's kind and code only: a database message can echo a row's value.
    const { name, code } = error as { name?: string; code?: string }
    report({ event: "import_check_failed", name: name ?? "error", code: code ?? "no code" })
    return { status: "unavailable", invalidSource: source.invalid }
  }
  if (!state) redirect("/admin/mfa")
  return state
}

const rollback = z.object({ batch: z.uuid(), reason: z.string().trim().min(3).max(500) })

/** Ticket 57: rolls a batch back (lib/imports/batches); a suppressed listing's public pages follow at once. */
export async function rollBackImport(data: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const parsed = rollback.safeParse(Object.fromEntries(data))
  if (!parsed.success) redirect("/admin/imports?error=invalid")
  const done = await rollbackImport(
    appDb(),
    { userId: user.id, sessionToken },
    parsed.data.batch,
    parsed.data.reason,
  )
  if (!done) redirect("/admin/mfa")
  if (done === "gone") redirect("/admin/imports?error=gone")
  for (const shop of done.suppressed) for (const tag of publicTags(shop)) updateTag(tag)
  redirect("/admin/imports?done=rolled_back")
}
