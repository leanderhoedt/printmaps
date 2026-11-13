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

// Ticket 52 (FR-036): the import's dry run. It reads the staff decision itself (Proxy and the page are not trusted
// here); the database checks the editor's role and stepped-up session again. Nothing is written, so nothing is audited.

export type PreviewState = {
  status: "idle" | "checked" | "applied" | "unavailable"
  /** The source fields that break their rule. */
  invalidSource: SourceField[]
  file?: FileProblem
  preview?: Preview
  /** Ticket 57: why an approval did not run (an invalid source; a file other than the one checked). */
  applyProblem?: "source" | "changed"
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
 * Ticket 95: the editor's decision on each possible duplicate, `decide.<row>` (skip, another location of the same
 * business, a different business) with `seen.<row>`, what the preview showed for it. Skipping needs no entry.
 */
const decided = z.object({
  n: z.coerce
    .number()
    .int()
    .min(2)
    .max(MAX_ROWS + 1),
  choice: z.enum(["location", "business"]),
  seen: z.string().min(1).max(10_000),
})
function readDecisions(data: FormData): Record<string, Decision> {
  const decisions: Record<string, Decision> = {}
  for (const [key, value] of data.entries()) {
    if (!key.startsWith("decide.")) continue
    const parsed = decided.safeParse({
      n: key.slice(7),
      choice: value,
      seen: data.get(`seen.${key.slice(7)}`),
    })
    if (parsed.success)
      decisions[parsed.data.n] = { choice: parsed.data.choice, seen: parsed.data.seen }
  }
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
          chosen,
          source: source.source,
          decisions,
        },
        context,
      )
      if (!applied) return null
      if (applied === "changed")
        return { status: "checked", invalidSource: source.invalid, applyProblem: "changed" }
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
    console.error("Import check failed:", name ?? "error", code ?? "no code")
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
