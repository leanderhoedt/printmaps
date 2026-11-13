import "server-only"

import { z } from "zod"

import type { Account } from "@/lib/claims"
import { appDb } from "@/lib/db/pool"

import { addMedia, MEDIA_USES, readMediaInput, type MediaField } from "./assets"
import type { MediaProblem } from "./process"

/*
 * Ticket 50: one upload as both forms send it (an owner's dashboard, an editor's listing page). The values typed come
 * back with an answer, so an error never empties the form; the file never comes back.
 */
export type UploadState = {
  status:
    | "idle"
    | "added"
    | "invalid"
    | "problem"
    | "erased"
    | "rate"
    | "unavailable"
    | "refused"
    | "failed"
  invalid?: MediaField[]
  problem?: MediaProblem | "missing"
  values?: Record<string, string | string[]>
}

const TEXT = ["kind", "altText", "rightsHolder", "licence", "attribution", "consent"] as const

export async function uploadMedia(account: Account, form: FormData): Promise<UploadState> {
  const values = {
    ...Object.fromEntries(TEXT.map((f) => [f, String(form.get(f) ?? "").slice(0, 600)])),
    allowedUses: form.getAll("allowedUses").map(String).slice(0, MEDIA_USES.length),
  }
  const listing = z.uuid().safeParse(form.get("listing")).data
  const file = form.get("file")
  const read = readMediaInput(values as Parameters<typeof readMediaInput>[0])
  if (!listing) return { status: "failed", values }
  if (!(file instanceof File) || file.size === 0)
    return { status: "problem", problem: "missing", invalid: read.invalid, values }
  if ("invalid" in read) return { status: "invalid", invalid: read.invalid, values }
  try {
    const outcome = await addMedia(
      appDb(),
      account,
      listing,
      { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name },
      read.input,
    )
    if (!outcome) return { status: "refused", values }
    if (outcome.status === "added") return { status: "added" }
    if (outcome.status === "problem") return { status: "problem", problem: outcome.problem, values }
    return { status: outcome.status === "invalid" ? "failed" : outcome.status, values }
  } catch (error) {
    // The kind and code only: a database message can echo a value.
    const { name, code } = error as { name?: string; code?: string }
    console.error("Media upload failed:", name ?? "error", code ?? "no code")
    return { status: "failed", values }
  }
}
