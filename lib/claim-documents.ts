import "server-only"

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto"

import pg from "pg"
import { z } from "zod"

import type { Account } from "@/lib/claims"
import type { Db } from "@/lib/db/pool"
import { cleanFileName, MAX_MEDIA_BYTES, processImage, sniff } from "@/lib/media/process"
import { mediaStoreAvailable, putEvidence, readEvidence, removeEvidence } from "@/lib/media/store"

/*
 * Ticket 53 (FR-025, FR-051; COPY §8; docs/05; migration 0043): a claimant's private documents. A PDF is kept as sent
 * (checked by its first bytes and its size); a JPEG or PNG is made anew without metadata, as media are. Editors open one
 * through a signed link that names the document, the editor and an expiry five minutes out; the route checks the link
 * and the stepped-up session again. A document is evidence an editor weighs, never proof of ownership by itself.
 */
export const MAX_DOCUMENTS = 3
const LINK_SECONDS = 300

export type DocumentProblem = "too_large" | "unsupported_type" | "unreadable"
export type AddDocumentOutcome =
  | { status: "added"; id: string }
  | { status: "problem"; problem: DocumentProblem }
  | { status: "not_pending" | "full" | "unavailable" | "invalid" }

const code = (error: unknown) => (error as { code?: string }).code
const message = (error: unknown) => (error as { message?: string }).message

/** What the store keeps of a sent file: a PDF as it is, an image made anew; or the problem with it. */
export async function readDocument(bytes: Uint8Array) {
  if (bytes.byteLength > MAX_MEDIA_BYTES) return { problem: "too_large" as const }
  const pdf =
    bytes.byteLength > 8 && new TextDecoder("latin1").decode(bytes.subarray(0, 5)) === "%PDF-"
  if (pdf)
    return {
      bytes,
      ext: "pdf" as const,
      contentType: "application/pdf" as const,
    }
  const kind = sniff(bytes)
  if (kind !== "jpeg" && kind !== "png") return { problem: "unsupported_type" as const }
  const made = await processImage(bytes)
  if ("problem" in made)
    return {
      problem: made.problem === "too_large" ? ("too_large" as const) : ("unreadable" as const),
    }
  return {
    bytes: made.bytes,
    ext: made.ext as "jpg" | "png",
    contentType: made.contentType as "image/jpeg" | "image/png",
  }
}

/** Adds a document to the caller's own pending claim; null when the caller may not. */
export async function addClaimDocument(
  db: pg.Pool,
  account: Account,
  claim: string,
  file: { bytes: Uint8Array; name: string },
): Promise<AddDocumentOutcome | null> {
  if (!mediaStoreAvailable()) return { status: "unavailable" }
  if (!z.uuid().safeParse(claim).success) return null
  const made = await readDocument(file.bytes)
  if ("problem" in made) return { status: "problem", problem: made.problem! }
  const key = `${randomUUID()}.${made.ext}`
  await putEvidence(key, made.bytes)
  try {
    const { rows } = await db.query<{ id: string }>(
      "select public.claim_document_add($1, $2, $3, $4, $5, $6, $7, $8) as id",
      [
        account.userId,
        account.sessionToken,
        claim,
        key,
        made.contentType,
        made.bytes.byteLength,
        createHash("sha256").update(made.bytes).digest("hex"),
        cleanFileName(file.name),
      ],
    )
    return { status: "added", id: rows[0]!.id }
  } catch (error) {
    await removeEvidence(key)
    if (code(error) === "42501") return null
    if (code(error) === "22023") {
      const why = message(error)
      return { status: why === "not_pending" || why === "full" ? why : "invalid" }
    }
    throw error
  }
}

export type ClaimDocument = {
  id: string
  fileName: string
  contentType: string
  uploadedAt: string
  bytes?: number
}

/** The claimant's own documents for a claim (names only); null when the caller may not. */
export async function ownClaimDocuments(db: Db, account: Account, claim: string) {
  if (!z.uuid().safeParse(claim).success) return null
  try {
    const { rows } = await db.query<ClaimDocument>(
      `select id, file_name as "fileName", content_type as "contentType", uploaded_at::text as "uploadedAt"
       from public.own_claim_documents($1, $2, $3)`,
      [account.userId, account.sessionToken, claim],
    )
    return rows
  } catch (error) {
    if (code(error) === "42501") return null
    throw error
  }
}

/** Staff only: a claim's documents, each with a signed link valid for five minutes; null when refused. */
export async function staffClaimDocuments(db: Db, staff: Account, claim: string) {
  try {
    const { rows } = await db.query<ClaimDocument>(
      `select id, file_name as "fileName", content_type as "contentType", bytes,
              uploaded_at::text as "uploadedAt"
       from public.staff_claim_documents($1, $2, $3)`,
      [staff.userId, staff.sessionToken, claim],
    )
    return rows.map((row) => ({ ...row, href: documentLink(claim, row.id, staff.userId) }))
  } catch (error) {
    if (code(error) === "42501") return null
    throw error
  }
}

const key = () => {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) throw new Error("Set BETTER_AUTH_SECRET.")
  return createHmac("sha256", secret).update("claim-document-link").digest() // its own key, not the sign-in one
}
const signature = (document: string, user: string, expires: number) =>
  createHmac("sha256", key()).update(`${document}:${user}:${expires}`).digest("base64url")

/** A link to one document for one editor, valid for five minutes. */
export function documentLink(claim: string, document: string, user: string, now = Date.now()) {
  const expires = Math.floor(now / 1000) + LINK_SECONDS
  return `/admin/claims/${claim}/documents/${document}?expires=${expires}&signature=${signature(document, user, expires)}`
}

/** Whether a link was made for this document and this editor, and has not expired. */
export function linkValid(
  document: string,
  user: string,
  expires: string | null,
  given: string | null,
) {
  const at = Number(expires)
  if (!given || !Number.isInteger(at) || at < Math.floor(Date.now() / 1000)) return false
  const wanted = Buffer.from(signature(document, user, at))
  const got = Buffer.from(given)
  return got.length === wanted.length && timingSafeEqual(got, wanted)
}

/** Staff only: a document's file; "gone" or null (refused) otherwise. */
export async function claimDocumentFile(db: Db, staff: Account, document: string) {
  if (!z.uuid().safeParse(document).success) return "gone" as const
  try {
    const { rows } = await db.query<{ object_key: string; content_type: string }>(
      "select object_key, content_type from public.staff_claim_document_file($1, $2, $3)",
      [staff.userId, staff.sessionToken, document],
    )
    return { bytes: await readEvidence(rows[0]!.object_key), contentType: rows[0]!.content_type }
  } catch (error) {
    if (code(error) === "42501") return null
    if (code(error) === "P0002" || code(error) === "ENOENT") return "gone" as const
    throw error
  }
}

/** The answer for a document: never cached or sniffed; a PDF downloads, an image opens sandboxed. */
export function documentResponse(file: Awaited<ReturnType<typeof claimDocumentFile>>) {
  const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" }
  if (!file || file === "gone") return new Response(null, { status: 404, headers })
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      ...headers,
      "content-type": file.contentType,
      "content-security-policy": "default-src 'none'; sandbox",
      "content-disposition": file.contentType === "application/pdf" ? "attachment" : "inline",
      "referrer-policy": "no-referrer",
    },
  })
}

/** The retention job's class: documents of claims decided 90 days ago or more, with their files. */
export async function purgeClaimDocuments(db: pg.Pool, at: Date | null) {
  const client = await db.connect()
  try {
    await client.query("begin")
    const { rows } = await client.query<{ object_key: string }>(
      "select object_key from public.claim_documents_purge(coalesce($1, now()))",
      [at],
    )
    for (const { object_key } of rows) await removeEvidence(object_key)
    await client.query("commit")
    return rows.length
  } catch (error) {
    await client.query("rollback").catch(() => {})
    throw error
  } finally {
    client.release()
  }
}
