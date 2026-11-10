"use server"

import { redirect } from "next/navigation"

import { staffSession } from "@/lib/auth/staff"
import { appDb, publicDb } from "@/lib/db/pool"
import { getFacetOptions } from "@/lib/discovery/facets"
import { FACETS } from "@/lib/discovery/query"
import { readGazetteer } from "@/lib/gazetteer"
import { previewImport, type Preview } from "@/lib/imports/preview"
import {
  IMPORT_FIELDS,
  readFile,
  readSource,
  SOURCE_FIELDS,
  type FileProblem,
  type Mapping,
  type SourceField,
} from "@/lib/imports/rows"

// Ticket 52 (FR-036): the import's dry run. It reads the staff decision itself (Proxy and the page are not trusted
// here); the database checks the editor's role and stepped-up session again. Nothing is written, so nothing is audited.

export type PreviewState = {
  status: "idle" | "checked" | "unavailable"
  /** The source fields that break their rule. */
  source: SourceField[]
  file?: FileProblem
  preview?: Preview
}

/**
 * The editor's columns, when they belong to this file: the form sends the header row its mapping was chosen for, so a
 * mapping is never applied to another file's columns.
 */
function chosenMapping(form: FormData, headers: string[]): Mapping | null {
  if (form.get("headers") !== JSON.stringify(headers)) return null
  return Object.fromEntries(
    IMPORT_FIELDS.map((field) => {
      const value = form.get(`map.${field}`)
      const column = typeof value === "string" && /^\d{1,4}$/.test(value) ? Number(value) : null
      return [field, column !== null && column < headers.length ? column : null]
    }),
  ) as Mapping
}

export async function checkImport(_: PreviewState, form: FormData): Promise<PreviewState> {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  const source = readSource(
    Object.fromEntries(
      SOURCE_FIELDS.map((f) => [f, typeof form.get(f) === "string" ? (form.get(f) as string) : ""]),
    ),
    new Date().toISOString().slice(0, 10),
  )
  const file = form.get("file")
  const bytes = file instanceof File ? new Uint8Array(await file.arrayBuffer()) : new Uint8Array()
  const [facets, places] = await Promise.all([getFacetOptions(), readGazetteer(publicDb())])
  const terms = new Map(
    FACETS.flatMap((f) => facets[f].flatMap((o) => o.members.map((t) => [t.id, t.label] as const))),
  )
  const actor = { userId: user.id, sessionToken }
  // The editor's mapping is read against this file's header row.
  const read = readFile(bytes)
  const mapping = "records" in read ? chosenMapping(form, read.records[0]!) : null
  let preview: Awaited<ReturnType<typeof previewImport>>
  try {
    if (!places) throw new Error("The gazetteer could not be read")
    preview = await previewImport(appDb(), actor, bytes, mapping, { places, terms })
  } catch (error) {
    console.error("Import check failed:", error instanceof Error ? error.message : error)
    return { status: "unavailable", source: source.problems }
  }
  if (!preview) redirect("/admin/mfa")
  if (!("headers" in preview))
    return { status: "checked", source: source.problems, file: preview.problem }
  return { status: "checked", source: source.problems, preview }
}
