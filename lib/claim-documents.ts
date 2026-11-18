import "server-only"

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto"

import pg from "pg"
import { z } from "zod"

import type { Account } from "@/lib/claims"
import type { Db } from "@/lib/db/pool"
import { scanBytes, scannerAddress } from "@/lib/malware-scan"
import { inTransaction, privateFileResponse } from "@/lib/media/assets"
import { cleanFileName, MAX_MEDIA_BYTES, processImage, sniff } from "@/lib/media/process"
import { checkPdf } from "@/lib/pdf-check"
import {
  evidenceBefore,
  mediaStoreAvailable,
  putEvidence,
  readEvidence,
  removeEvidence,
} from "@/lib/media/store"
import { report } from "@/lib/monitoring"

/*
 * Ticket 53 (FR-025, FR-051; COPY §8; docs/05; migration 0043): a claimant's private documents. A PDF is kept as sent
 * (checked by its first bytes and its size); a JPEG or PNG is made anew without metadata, as media are. Editors open one
 * through a signed link that names the document, the editor and an expiry five minutes out; the route checks the link
 * and the stepped-up session again. A document is evidence an editor weighs, never proof of ownership by itself.
 */
export const MAX_DOCUMENTS = 3
const LINK_SECONDS = 300

/**
 * too_large, unsupported_type, unreadable: as for media; pdf_unavailable: no malware scanner is configured, so no PDF is
 * taken (fail closed); pdf_refused: encrypted, active content, or a structure the check cannot read; infected: the scan
 * found malware; scan_failed: the scan did not answer (timeout, error): refused, never passed.
 */
export type DocumentProblem =
  | "too_large"
  | "unsupported_type"
  | "unreadable"
  | "pdf_unavailable"
  | "pdf_refused"
  | "infected"
  | "scan_failed"
export type AddDocumentOutcome =
  | { status: "added"; id: string }
  | { status: "problem"; problem: DocumentProblem }
  | { status: "not_pending" | "full" | "unavailable" | "invalid" }

const code = (error: unknown) => (error as { code?: string }).code
const message = (error: unknown) => (error as { message?: string }).message

/**
 * Whether PDFs are taken here (ticket 98): only when the owner turned them on (`CLAIM_PDF_EVIDENCE=on`) and a malware
 * scanner is configured. Off by default: the structural check is defence in depth, not a parser; ticket 100 (a
 * normaliser in the isolated scanner) comes before turning PDFs on in production.
 */
export const pdfAccepted = () =>
  process.env.CLAIM_PDF_EVIDENCE === "on" && scannerAddress() !== null

/**
 * What the store keeps of a sent file, judged by its bytes (never its name or declared type), with how it was made safe;
 * or the problem with it. A JPEG or PNG is made anew without metadata ('reencoded'). A PDF must pass the structural
 * check and a clean malware scan ('scanned', with the scanner's version); with no scanner configured no PDF is taken.
 */
export async function readDocument(bytes: Uint8Array) {
  if (bytes.byteLength > MAX_MEDIA_BYTES) return { problem: "too_large" as const }
  const pdf =
    bytes.byteLength > 8 && new TextDecoder("latin1").decode(bytes.subarray(0, 5)) === "%PDF-"
  if (pdf) {
    if (!pdfAccepted()) return { problem: "pdf_unavailable" as const }
    if (checkPdf(bytes)) return { problem: "pdf_refused" as const }
    const scan = await scanBytes(bytes)
    if (scan.status === "infected") {
      report({ event: "claim_document_infected", level: "warning", signature: scan.signature })
      return { problem: "infected" as const }
    }
    if (scan.status !== "clean") {
      report({ event: "claim_document_scan_failed", reason: scan.reason })
      return { problem: "scan_failed" as const }
    }
    return {
      bytes,
      ext: "pdf" as const,
      contentType: "application/pdf" as const,
      checked: "scanned" as const,
      checkedBy: scan.scanner,
    }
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
    checked: "reencoded" as const,
    checkedBy: null,
  }
}

/** What a refusal from the database means for an add; anything else is thrown. */
function refusal(error: unknown): AddDocumentOutcome | null {
  if (code(error) === "42501") return null
  if (code(error) === "22023") {
    const why = message(error)
    return { status: why === "not_pending" || why === "full" ? why : "invalid" }
  }
  throw error
}

/**
 * Adds a document to the caller's own pending claim; null when the caller may not. The database says whether the caller
 * may add one before the file is read, so nobody makes the server decode a file for a claim that isn't theirs.
 */
export async function addClaimDocument(
  db: pg.Pool,
  account: Account,
  claim: string,
  file: { bytes: Uint8Array; name: string },
): Promise<AddDocumentOutcome | null> {
  if (!mediaStoreAvailable()) return { status: "unavailable" }
  if (!z.uuid().safeParse(claim).success) return null
  try {
    await db.query("select public.claim_document_check($1, $2, $3)", [
      account.userId,
      account.sessionToken,
      claim,
    ])
  } catch (error) {
    return refusal(error)
  }
  const made = await readDocument(file.bytes)
  if ("problem" in made) return { status: "problem", problem: made.problem! }
  const stored = `${randomUUID()}.${made.ext}`
  // ponytail: a crash between the write and the insert leaves a file no row names; the retention job deletes it.
  await putEvidence(stored, made.bytes)
  try {
    const { rows } = await db.query<{ id: string }>(
      "select public.claim_document_add($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) as id",
      [
        account.userId,
        account.sessionToken,
        claim,
        stored,
        made.contentType,
        made.bytes.byteLength,
        createHash("sha256").update(made.bytes).digest("hex"),
        cleanFileName(file.name, "document"),
        made.checked,
        made.checkedBy,
      ],
    )
    return { status: "added", id: rows[0]!.id }
  } catch (error) {
    await removeEvidence(stored).catch(() => {}) // the job deletes it later; the database's answer matters here
    return refusal(error)
  }
}

export type ClaimDocument = {
  id: string
  fileName: string
  contentType: string
  uploadedAt: string
  bytes?: number
  /** Staff only: whether it was made safe and may be opened (an unchecked PDF from before ticket 98 may not). */
  openable?: boolean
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

/** Staff only: a claim's documents, each it may open with a signed link valid for five minutes; null when refused. */
export async function staffClaimDocuments(db: Db, staff: Account, claim: string) {
  try {
    const { rows } = await db.query<ClaimDocument>(
      `select id, file_name as "fileName", content_type as "contentType", bytes,
              uploaded_at::text as "uploadedAt", openable
       from public.staff_claim_documents($1, $2, $3)`,
      [staff.userId, staff.sessionToken, claim],
    )
    return rows.map((row) => ({
      ...row,
      href: row.openable ? documentLink(claim, row.id, staff.userId) : null,
    }))
  } catch (error) {
    if (code(error) === "42501") return null
    throw error
  }
}

const linkKey = () => {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) throw new Error("Set BETTER_AUTH_SECRET.")
  return createHmac("sha256", secret).update("claim-document-link").digest() // its own key, not the sign-in one
}
const signature = (claim: string, document: string, user: string, expires: number) =>
  createHmac("sha256", linkKey())
    .update(`${claim}:${document}:${user}:${expires}`)
    .digest("base64url")

/** A link to one document of one claim for one editor, valid for five minutes. */
export function documentLink(claim: string, document: string, user: string, now = Date.now()) {
  const expires = Math.floor(now / 1000) + LINK_SECONDS
  return `/admin/claims/${claim}/documents/${document}?expires=${expires}&signature=${signature(claim, document, user, expires)}`
}

/** Whether a link was made for this claim's document and this editor, and has not expired. */
export function linkValid(
  claim: string,
  document: string,
  user: string,
  expires: string | null,
  given: string | null,
) {
  const at = Number(expires)
  if (!given || !Number.isInteger(at) || at < Math.floor(Date.now() / 1000)) return false
  if (at > Math.floor(Date.now() / 1000) + LINK_SECONDS) return false // no link outlives its five minutes
  const wanted = Buffer.from(signature(claim, document, user, at))
  const got = Buffer.from(given)
  return got.length === wanted.length && timingSafeEqual(got, wanted)
}

/** Staff only: a claim's document's file (the opening audited); "gone" or null (refused) otherwise. */
export async function claimDocumentFile(db: Db, staff: Account, claim: string, document: string) {
  if (!z.uuid().safeParse(document).success || !z.uuid().safeParse(claim).success)
    return "gone" as const
  try {
    const { rows } = await db.query<{ object_key: string; content_type: string }>(
      "select object_key, content_type from public.staff_claim_document_file($1, $2, $3, $4)",
      [staff.userId, staff.sessionToken, claim, document],
    )
    return { bytes: await readEvidence(rows[0]!.object_key), contentType: rows[0]!.content_type }
  } catch (error) {
    if (code(error) === "42501") return null
    if (code(error) === "P0002" || code(error) === "ENOENT") return "gone" as const
    throw error
  }
}

/**
 * The answer for a document: a private file's (never cached or sniffed, sandboxed, same-origin only); a PDF is always a
 * download under a fixed name, never shown in the browser's own viewer.
 */
export function documentResponse(file: Awaited<ReturnType<typeof claimDocumentFile>>) {
  const response = privateFileResponse(file)
  if (response.ok) {
    response.headers.set("referrer-policy", "no-referrer")
    response.headers.set("cross-origin-resource-policy", "same-origin")
    if (file && file !== "gone" && file.contentType === "application/pdf")
      response.headers.set("content-disposition", 'attachment; filename="claim-document.pdf"')
  }
  return response
}

/**
 * The retention job's class: documents of claims decided 90 days ago or more, with their files, in one transaction;
 * then every evidence file older than an hour that no row names (a row gone with its account or claim, or an add that
 * failed half way). The hour keeps an add in progress, whose file is written just before its row, out of reach.
 */
export async function purgeClaimDocuments(db: pg.Pool, at: Date | null, now = Date.now()) {
  const purged = await inTransaction(db, async (client) => {
    const { rows } = await client.query<{ object_key: string }>(
      "select object_key from public.claim_documents_purge(coalesce($1, now()))",
      [at],
    )
    for (const { object_key } of rows) await removeEvidence(object_key)
    return rows.length
  })
  if (!mediaStoreAvailable()) return purged
  const old = await evidenceBefore(now - 3_600_000)
  if (!old.length) return purged
  const { rows } = await db.query<{ key: string }>(
    "select k as key from public.claim_document_orphans($1::text[]) k",
    [old],
  )
  for (const { key } of rows) await removeEvidence(key)
  return purged + rows.length
}
