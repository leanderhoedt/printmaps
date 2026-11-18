import "server-only"

import { z } from "zod"

import type { Account } from "@/lib/claims"
import { appDb } from "@/lib/db/pool"
import { siteUrl } from "@/lib/site-url"

import { addMedia, MEDIA_USES, readMediaInput, type MediaField } from "./assets"
import { MAX_MEDIA_BYTES, type MediaProblem } from "./process"
import { report } from "@/lib/monitoring"

/*
 * Ticket 50: one upload as both forms send it (an owner's media page, an editor's listing page), to a Route Handler,
 * so Server Actions keep Next.js's 1 MB limit. Only a same-origin post is taken; a body over the limit is refused
 * before it is read. The values typed come back with an answer, so an error never empties the form; the file never
 * comes back. Without JavaScript the form posts natively and is sent back to its page.
 */
export type UploadState = {
  status:
    | "idle"
    | "added"
    | "invalid"
    | "problem"
    | "erased"
    | "rate"
    | "draft"
    | "unavailable"
    | "refused"
    | "failed"
  invalid?: MediaField[]
  problem?: MediaProblem | "missing"
  values?: Record<string, string | string[]>
}

const TEXT = ["kind", "altText", "rightsHolder", "licence", "attribution", "consent"] as const
/** The file and the form fields with their multipart framing. */
const MAX_REQUEST = MAX_MEDIA_BYTES + 64 * 1024

async function uploadMedia(
  account: Account,
  listing: string,
  form: FormData,
): Promise<UploadState> {
  const values = {
    ...Object.fromEntries(TEXT.map((f) => [f, String(form.get(f) ?? "").slice(0, 600)])),
    allowedUses: form.getAll("allowedUses").map(String).slice(0, MEDIA_USES.length),
  }
  const file = form.get("file")
  const read = readMediaInput(values as Parameters<typeof readMediaInput>[0])
  const missing = !(file instanceof File) || file.size === 0
  if (missing || "invalid" in read)
    return {
      status: "invalid",
      invalid: "invalid" in read ? read.invalid : [],
      problem: missing ? "missing" : undefined,
      values,
    }
  try {
    const outcome = await addMedia(
      appDb(),
      account,
      listing,
      { bytes: new Uint8Array(await (file as File).arrayBuffer()), name: (file as File).name },
      read.input,
    )
    if (!outcome) return { status: "refused", values }
    if (outcome.status === "added") return { status: "added" }
    if (outcome.status === "problem") return { status: "problem", problem: outcome.problem, values }
    return { status: outcome.status === "invalid" ? "failed" : outcome.status, values }
  } catch (error) {
    // The kind and code only: a database message can echo a value.
    const { name, code } = error as { name?: string; code?: string }
    report({ event: "media_upload_failed", name: name ?? "error", code: code ?? "no code" })
    return { status: "failed", values }
  }
}

/**
 * Answers an upload request: `account` is the caller (null when signed out), `listing` the listing it is for (from
 * the path, or the form's `listing` when null), `back` the page a native post returns to.
 */
export async function receiveUpload(
  request: Request,
  account: Account | null,
  listing: string | null,
  back: string,
) {
  const headers = { "cache-control": "no-store" }
  if (request.headers.get("origin") !== siteUrl().origin)
    return new Response(null, { status: 403, headers })
  const json = (request.headers.get("accept") ?? "").includes("application/json")
  // A native post (before JavaScript loads) returns to its page with the outcome; the typed values are not kept.
  const answer = (state: UploadState, status = 200) =>
    json
      ? Response.json(state, { status, headers })
      : Response.redirect(new URL(`${back}?upload=${state.status}`, siteUrl()), 303)
  const length = Number(request.headers.get("content-length"))
  if (!length) return answer({ status: "failed" }, 411)
  if (length > MAX_REQUEST) return answer({ status: "problem", problem: "too_large" }, 413)
  if (!account) return answer({ status: "refused" }, 401)
  const form = await request.formData().catch(() => null)
  const target = z.uuid().safeParse(listing ?? form?.get("listing")).data
  if (!form || !target) return answer({ status: "failed" }, 400)
  return answer(await uploadMedia(account, target, form))
}
