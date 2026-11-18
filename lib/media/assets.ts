import "server-only"

import { randomUUID } from "node:crypto"

import pg from "pg"
import { z } from "zod"

import type { Account } from "@/lib/claims"
import type { Db } from "@/lib/db/pool"
import { ENUMS, type Enum } from "@/lib/db/types"

import { cleanFileName, makeDerivatives, processImage, type MediaProblem } from "./process"
import {
  mediaBefore,
  mediaStoreAvailable,
  publish,
  publishDerivatives,
  putPrivate,
  readStored,
  removeMediaFile,
  removeStored,
  unpublish,
} from "./store"
import { report } from "@/lib/monitoring"

/*
 * Ticket 50 (FR-016, FR-034; TEST-SEAMS S5 `decideMedia`): a listing's logos and photos, through migration 0037. An
 * owner or an editor adds one with its rights; editors approve or reject it; an approved file is copied to the public
 * area, and nothing else ever is. Each step that moves a file runs inside the database transaction that records it,
 * so a failed copy or deletion leaves the record as it was.
 */
export const MEDIA_KINDS = ENUMS.media_kind
export const MEDIA_USES = ["profile", "share_assets", "press"] as const
export const LICENCES = ["own_work", "licensed", "permission"] as const
export type MediaKind = (typeof MEDIA_KINDS)[number]
export type MediaUse = (typeof MEDIA_USES)[number]

const optional = (min: number, max: number) =>
  z
    .string()
    .trim()
    .transform((v) => v || undefined)
    .pipe(z.string().min(min).max(max).optional())
const mediaInput = z.object({
  kind: z.enum(MEDIA_KINDS),
  altText: z.string().trim().min(3).max(300),
  rightsHolder: z.string().trim().min(2).max(200),
  licence: z.enum(LICENCES),
  attribution: optional(2, 200),
  consent: optional(3, 500),
  allowedUses: z
    .array(z.enum(MEDIA_USES))
    .min(1)
    .max(3)
    .transform((uses) => [...new Set(uses)]),
})
export type MediaInput = z.infer<typeof mediaInput>
export type MediaField = keyof MediaInput

/** The rights and description an upload needs (the database checks them again); the fields that break their rule. */
export function readMediaInput(raw: Record<keyof MediaInput, unknown>) {
  const parsed = mediaInput.safeParse(raw)
  if (parsed.success) return { input: parsed.data }
  return { invalid: [...new Set(parsed.error.issues.map((i) => i.path[0] as MediaField))] }
}

export type AddOutcome =
  | { status: "added"; id: string }
  | { status: "problem"; problem: MediaProblem }
  | { status: "erased" | "rate" | "draft" | "unavailable" | "invalid" }

const code = (error: unknown) => (error as { code?: string }).code
const message = (error: unknown) => (error as { message?: string }).message
/** media_upload_check's answers: null for a caller who may not add here; undefined for any other error. */
const refusal = (error: unknown): AddOutcome | null | undefined =>
  code(error) === "42501"
    ? null
    : code(error) === "54000"
      ? { status: "rate" }
      : code(error) === "22023" && message(error) === "draft"
        ? { status: "draft" }
        : undefined

/** Adds an upload to a listing as a private record, waiting for an editor. Null when the caller may not. */
export async function addMedia(
  db: pg.Pool,
  account: Account,
  listing: string,
  file: { bytes: Uint8Array; name: string },
  input: MediaInput,
): Promise<AddOutcome | null> {
  if (!mediaStoreAvailable()) return { status: "unavailable" }
  if (!z.uuid().safeParse(listing).success) return null
  // May this account add to the listing now? Asked before the file is decoded or stored.
  try {
    await db.query("select public.media_upload_check($1, $2, $3)", [
      account.userId,
      account.sessionToken,
      listing,
    ])
  } catch (error) {
    const refused = refusal(error)
    if (refused !== undefined) return refused
    throw error
  }
  const made = await processImage(file.bytes)
  if ("problem" in made) return { status: "problem", problem: made.problem }
  const key = `${randomUUID()}.${made.ext}`
  await putPrivate(key, made.bytes)
  try {
    const { rows } = await db.query<{ id: string }>(
      `select public.media_add($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) as id`,
      [
        account.userId,
        account.sessionToken,
        listing,
        input.kind,
        key,
        made.contentType,
        made.bytes.byteLength,
        made.width,
        made.height,
        made.sha256,
        cleanFileName(file.name),
        input.altText,
        input.rightsHolder,
        input.licence,
        input.attribution ?? null,
        input.consent ?? null,
        input.allowedUses,
      ],
    )
    return { status: "added", id: rows[0]!.id }
  } catch (error) {
    // ponytail: a crash between the file and its record leaves a private file no record names; sweep the private
    // area against the table if that ever happens.
    await removeStored(key)
    const refused = refusal(error)
    if (refused !== undefined) return refused
    if (code(error) === "22023")
      return { status: message(error) === "erased" ? "erased" : "invalid" }
    throw error
  }
}

export type ListingMedia = {
  id: string
  kind: MediaKind
  status: Enum<"media_status">
  fileName: string
  altText: string | null
  allowedUses: MediaUse[]
  uploadedAt: string
  decidedAt: string | null
}

/** The listing's media, newest first; null when the caller may not add to it. */
export async function listingMedia(
  db: Db,
  account: Account,
  listing: string,
): Promise<ListingMedia[] | null> {
  try {
    const { rows } = await db.query<ListingMedia>(
      `select id, kind, status, file_name as "fileName", alt_text as "altText", allowed_uses as "allowedUses",
              uploaded_at::text as "uploadedAt", decided_at::text as "decidedAt"
       from public.listing_media($1, $2, $3)`,
      [account.userId, account.sessionToken, listing],
    )
    return rows
  } catch (error) {
    if (code(error) === "42501") return null
    throw error
  }
}

export type QueuedMedia = {
  id: string
  shopId: string
  shopSlug: string
  shopName: string
  kind: MediaKind
  contentType: string
  bytes: number
  width: number
  height: number
  fileName: string
  altText: string | null
  rightsHolder: string | null
  licence: (typeof LICENCES)[number] | null
  attribution: string | null
  consent: string | null
  allowedUses: MediaUse[]
  uploadedAt: string
}

/** Staff only: what waits for a decision, oldest first. Null when the session is refused. */
export async function staffMediaQueue(db: Db, staff: Account): Promise<QueuedMedia[] | null> {
  try {
    const { rows } = await db.query<QueuedMedia>(
      `select id, shop_id as "shopId", shop_slug as "shopSlug", shop_name as "shopName", kind,
              content_type as "contentType", bytes, width, height, file_name as "fileName", alt_text as "altText",
              rights_holder as "rightsHolder", licence, attribution, consent, allowed_uses as "allowedUses",
              uploaded_at::text as "uploadedAt"
       from public.staff_media_queue($1, $2)`,
      [staff.userId, staff.sessionToken],
    )
    return rows
  } catch (error) {
    if (code(error) === "42501") return null
    throw error
  }
}

/** Runs `work` in one transaction with the client; rolls back when it throws. */
export async function inTransaction<T>(db: pg.Pool, work: (client: pg.PoolClient) => Promise<T>) {
  const client = await db.connect()
  try {
    await client.query("begin")
    const result = await work(client)
    await client.query("commit")
    return result
  } catch (error) {
    await client.query("rollback").catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

export type DecideOutcome =
  { status: "done"; shop: string } | { status: "rights_incomplete" | "erased" | "reason" | "gone" }

/**
 * Staff only: approves (the file is copied to the public area in the same transaction) or rejects a waiting record.
 * Null when the session is refused.
 */
export async function decideMedia(
  db: pg.Pool,
  staff: Account,
  media: string,
  decision: "approved" | "rejected",
  reason: string,
): Promise<DecideOutcome | null> {
  if (!z.uuid().safeParse(media).success) return { status: "gone" }
  let published: string | undefined
  try {
    return await inTransaction(db, async (client) => {
      const { rows } = await client.query<{ object_key: string; shop_id: string }>(
        "select object_key, shop_id from public.media_decide($1, $2, $3, $4, $5)",
        [staff.userId, staff.sessionToken, media, decision, reason],
      )
      const { object_key: key, shop_id: shop } = rows[0]!
      if (decision === "approved") {
        published = key // set first: a copy that fails partway is removed too
        await publish(key)
        // Ticket 54: the sizes the profile serves, made once from the checked original (stored upright already).
        await publishDerivatives(key, await makeDerivatives(await readStored("private", key)))
      } else await unpublish(key)
      return { status: "done" as const, shop }
    })
  } catch (error) {
    // The record stays waiting (the commit failed after the copy): its file leaves the public area again.
    if (published) await unpublish(published)
    if (code(error) === "42501") return null
    if (code(error) === "P0002") return { status: "gone" }
    if (code(error) === "22023") {
      const why = message(error)
      return { status: why === "rights_incomplete" || why === "erased" ? why : "reason" }
    }
    throw error
  }
}

/**
 * Withdraws a record (an owner of its listing, or staff): it and its files are deleted together. Returns its listing
 * and whether it was public, "gone" when there is no such record, null when the caller may not.
 */
export async function withdrawMedia(db: pg.Pool, account: Account, media: string) {
  if (!z.uuid().safeParse(media).success) return "gone" as const
  try {
    const row = await inTransaction(db, async (client) => {
      const { rows } = await client.query<{
        object_key: string
        shop_id: string
        was_public: boolean
      }>("select object_key, shop_id, was_public from public.media_withdraw($1, $2, $3)", [
        account.userId,
        account.sessionToken,
        media,
      ])
      return rows[0]!
    })
    await removeAfter(row.object_key)
    return { shop: row.shop_id, wasPublic: row.was_public }
  } catch (error) {
    if (code(error) === "42501") return null
    if (code(error) === "P0002") return "gone" as const
    throw error
  }
}

/**
 * Ticket 54: an editor takes an approved image down (its rights ended or are disputed): the record and its files are
 * deleted together, audited as a takedown. Returns its listing, "gone" when there is no approved record, null when the
 * session is refused.
 */
export async function takeDownMedia(db: pg.Pool, staff: Account, media: string) {
  if (!z.uuid().safeParse(media).success) return "gone" as const
  try {
    const row = await inTransaction(db, async (client) => {
      const { rows } = await client.query<{ object_key: string; shop_id: string }>(
        "select object_key, shop_id from public.media_take_down($1, $2, $3)",
        [staff.userId, staff.sessionToken, media],
      )
      return rows[0]!
    })
    await removeAfter(row.object_key)
    return { shop: row.shop_id }
  } catch (error) {
    if (code(error) === "42501") return null
    if (code(error) === "P0002") return "gone" as const
    throw error
  }
}

/** The stored file of a record, for staff or an owner of its listing; "gone" or null (refused) otherwise. */
export async function mediaFile(db: Db, account: Account, media: string) {
  if (!z.uuid().safeParse(media).success) return "gone" as const
  try {
    const { rows } = await db.query<{ object_key: string; content_type: string }>(
      "select object_key, content_type from public.media_file($1, $2, $3)",
      [account.userId, account.sessionToken, media],
    )
    return {
      bytes: await readStored("private", rows[0]!.object_key),
      contentType: rows[0]!.content_type,
    }
  } catch (error) {
    if (code(error) === "42501") return null
    if (code(error) === "P0002" || code(error) === "ENOENT") return "gone" as const
    throw error
  }
}

/**
 * Ticket 99: a withdrawn, taken-down or purged record's files go after the record does, so a revocation never waits on
 * the store (delivery checks the database first: a file without its record is never served). A deletion that fails is
 * logged by its code and left to the retention job's orphan sweep.
 */
async function removeAfter(key: string) {
  try {
    await removeStored(key) // throws at once when no store is configured: caught the same way
  } catch (error) {
    report({ event: "media_deletion_deferred", level: "warning", code: code(error) ?? "error" })
  }
}

/** The retention job's media class: records not approved 30 days after upload; then their files. */
export async function purgeMedia(db: pg.Pool, at: Date | null) {
  const keys = await inTransaction(db, async (client) => {
    const { rows } = await client.query<{ object_key: string }>(
      "select object_key from public.media_purge(coalesce($1, now()))",
      [at],
    )
    return rows.map((r) => r.object_key)
  })
  for (const key of keys) await removeAfter(key)
  return keys.length
}

/**
 * The retention job's orphan sweep (ticket 99): media store files over an hour old whose record is gone (a deletion
 * that failed after its record went, or an upload that failed half way). Returns how many files it deleted.
 */
export async function sweepMediaOrphans(db: pg.Pool, now = Date.now()) {
  if (!mediaStoreAvailable()) return 0
  const files = await mediaBefore(now - 3_600_000)
  if (!files.length) return 0
  const { rows } = await db.query<{ id: string }>(
    "select id from public.media_orphans($1::text[]) id",
    [[...new Set(files.map((f) => f.id))]],
  )
  const orphans = new Set(rows.map((r) => r.id))
  let removed = 0
  for (const file of files.filter((f) => orphans.has(f.id))) {
    await removeMediaFile(file.key)
    removed++
  }
  return removed
}

/**
 * The answer for a private file: never cached or sniffed, and sandboxed, so an image opened on its own runs nothing.
 */
export function privateFileResponse(file: Awaited<ReturnType<typeof mediaFile>>) {
  const headers = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" }
  if (!file || file === "gone") return new Response(null, { status: 404, headers })
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      ...headers,
      "content-type": file.contentType,
      "content-security-policy": "default-src 'none'; sandbox",
      "content-disposition": "inline",
    },
  })
}
