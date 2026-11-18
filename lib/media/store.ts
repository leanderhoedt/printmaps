import "server-only"

import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises"
import path from "node:path"

import { derivativeKey } from "./names"
import { r2Config, r2Driver } from "./r2"
import { report } from "@/lib/monitoring"

/*
 * Tickets 50, 53 and 99: the media store. Shop media live in one private store with two areas, `private` (every upload)
 * and `public` (approved files and their derivatives, which the app still serves itself, with its checks); claim
 * evidence lives in a store of its own, never public. Two drivers behind one set of functions:
 * - disk, under MEDIA_DIR (development and tests): `private/`, `public/` and `evidence/` folders;
 * - R2 (MEDIA_STORE=r2, ADR-0011): a private media bucket (keys `private/…`, `public/…`) and a separate private evidence
 *   bucket, through R2's S3 API with credentials that stay on the server (lib/media/r2.ts).
 * Without either the store is unavailable and the upload forms say so. Keys are fresh ids with an extension, checked
 * here before any driver sees them, never a name from the upload.
 */
const KEY = /^[0-9a-f-]{36}\.(jpg|png|webp)$/
/** An approved image's derivative (ticket 54): its record's id part, then its width; public only. */
const DERIVATIVE = /^[0-9a-f-]{36}-\d{2,4}\.webp$/
const EVIDENCE_KEY = /^[0-9a-f-]{36}\.(pdf|jpg|png)$/
type Area = "private" | "public"

/** What the functions below need of a store. A missing object is an error with `code` "ENOENT". */
export type Bucket = "media" | "evidence"
export type Driver = {
  put(bucket: Bucket, key: string, bytes: Uint8Array, contentType: string): Promise<void>
  get(bucket: Bucket, key: string): Promise<Buffer>
  copy(bucket: Bucket, from: string, to: string): Promise<void>
  remove(bucket: Bucket, key: string): Promise<void>
  list(bucket: Bucket, prefix: string): Promise<{ key: string; modified: number }[]>
}

const CONTENT_TYPE: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
}
const typeOf = (key: string) => CONTENT_TYPE[key.slice(key.lastIndexOf(".") + 1)]!

/** The disk driver: MEDIA_DIR/private, /public and /evidence; never replaces a file on put. */
function diskDriver(dir: string): Driver {
  const folder = (bucket: Bucket, key: string) =>
    bucket === "evidence" ? path.join(dir, "evidence", key) : path.join(dir, key)
  return {
    async put(bucket, key, bytes) {
      const file = folder(bucket, key)
      await mkdir(path.dirname(file), { recursive: true, mode: 0o700 })
      await writeFile(file, bytes, { flag: "wx", mode: 0o600 })
    },
    get: (bucket, key) => readFile(folder(bucket, key)),
    async copy(bucket, from, to) {
      await mkdir(path.dirname(folder(bucket, to)), { recursive: true })
      await copyFile(folder(bucket, from), folder(bucket, to))
    },
    remove: (bucket, key) => rm(folder(bucket, key), { force: true }),
    async list(bucket, prefix) {
      const slash = prefix.lastIndexOf("/") + 1
      const [area, start] = [prefix.slice(0, slash), prefix.slice(slash)]
      const base = bucket === "evidence" ? path.join(dir, "evidence", area) : path.join(dir, area)
      const names = (await readdir(base).catch(() => [] as string[])).filter((n) =>
        n.startsWith(start),
      )
      const listed = await Promise.all(
        names.map(async (name) => {
          // A file deleted between the listing and its stat is simply no longer there.
          const info = await stat(path.join(base, name)).catch(() => null)
          return info ? { key: `${area}${name}`, modified: info.mtimeMs } : null
        }),
      )
      return listed.filter((entry) => entry !== null)
    },
  }
}

/** The configured driver, or null when no store is configured. */
let warned = false
function driver(): Driver | null {
  if (process.env.MEDIA_STORE === "r2") {
    const config = r2Config()
    if (!config && !warned) {
      warned = true // the names of the settings to check, never their values
      report({
        event: "store_misconfigured",
        detail:
          "MEDIA_STORE=r2, but R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_MEDIA_BUCKET or R2_EVIDENCE_BUCKET is missing or malformed: uploads are off",
      })
    }
    return config ? r2Driver(config) : null
  }
  return process.env.MEDIA_DIR ? diskDriver(path.resolve(process.env.MEDIA_DIR)) : null
}
const store = () => {
  const found = driver()
  if (!found) throw new Error("No media store configured")
  return found
}

export const mediaStoreAvailable = () => driver() !== null

const mediaKey = (area: Area, key: string) => {
  if (!KEY.test(key) && !(area === "public" && DERIVATIVE.test(key)))
    throw new Error("Not a media key")
  return `${area}/${key}`
}
const evidenceKey = (key: string) => {
  if (!EVIDENCE_KEY.test(key)) throw new Error("Not an evidence key")
  return key
}

/** Stores a new upload privately; never replaces a file. */
export const putPrivate = (key: string, bytes: Uint8Array) =>
  store().put("media", mediaKey("private", key), bytes, typeOf(key))

export const readStored = (area: Area, key: string) => store().get("media", mediaKey(area, key))

/** Copies an approved file to the public area. */
export const publish = (key: string) =>
  store().copy("media", mediaKey("private", key), mediaKey("public", key))

/** Writes an approved image's derivatives to the public area (ticket 54). */
export async function publishDerivatives(
  key: string,
  files: { width: number; bytes: Uint8Array }[],
) {
  const s = store()
  await Promise.all(
    files.map((f) =>
      s
        .remove("media", mediaKey("public", derivativeKey(key, f.width)))
        .then(() =>
          s.put("media", mediaKey("public", derivativeKey(key, f.width)), f.bytes, "image/webp"),
        ),
    ),
  )
}

/** Takes a file and its derivatives out of the public area (it stays private). */
export async function unpublish(key: string) {
  const original = mediaKey("public", key) // checked before the driver sees anything
  const s = store()
  const id = path.basename(key, path.extname(key))
  const derived = await s.list("media", `public/${id}-`)
  await Promise.all(
    [
      original,
      ...derived.map((d) => d.key).filter((k) => DERIVATIVE.test(k.slice("public/".length))),
    ].map((k) => s.remove("media", k)),
  )
}

/** Deletes a file from both areas. */
export const removeStored = (key: string) =>
  Promise.all([store().remove("media", mediaKey("private", key)), unpublish(key)])

/**
 * The media store's files last written before `before` (ms), with the record id each belongs to (an original's or a
 * derivative's), for the retention job's orphan sweep (ticket 99): files whose record is gone.
 */
export async function mediaBefore(before: number) {
  const s = store()
  const files = [...(await s.list("media", "private/")), ...(await s.list("media", "public/"))]
  return files
    .filter((f) => f.modified < before)
    .map((f) => ({ key: f.key, id: /([0-9a-f-]{36})/.exec(f.key)?.[1] }))
    .filter((f): f is { key: string; id: string } => Boolean(f.id))
}

/** Deletes one media store file by its full name (`private/…` or `public/…`), as the orphan sweep found it. */
export function removeMediaFile(name: string) {
  const [area, key] = name.split("/") as [Area, string]
  return store().remove("media", mediaKey(area, key ?? ""))
}

/*
 * Ticket 53 (D-070): the claim-evidence store, apart from shop media (with R2 its own private bucket). Only the app
 * reads it, for an editor's signed link; nothing is ever public.
 */

/** Stores a claim document; never replaces a file. */
export const putEvidence = (key: string, bytes: Uint8Array) =>
  store().put("evidence", evidenceKey(key), bytes, typeOf(key))

export const readEvidence = (key: string) => store().get("evidence", evidenceKey(key))

export const removeEvidence = (key: string) => store().remove("evidence", evidenceKey(key))

/** The evidence store's files last written before `before` (ms), by name; none when there is no store yet. */
export async function evidenceBefore(before: number) {
  const files = await store().list("evidence", "")
  return files.filter((f) => EVIDENCE_KEY.test(f.key) && f.modified < before).map((f) => f.key)
}
