import "server-only"

import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises"
import path from "node:path"

import { derivativeKey } from "./names"

/*
 * Ticket 50: the media store. Two areas: `private` holds every upload, `public` only approved files (an approval
 * copies one there, a withdrawal or a purge deletes it). This is the local store, on disk under MEDIA_DIR (default
 * `.data/media` from `pnpm db:env`), for development and the tests. No production store is provisioned: the owner
 * approves a provider first: Cloudflare R2 is selected (D-067, ADR-0011), its driver waits for the account. Without MEDIA_DIR (an app
 * environment, where no disk lasts between requests) the store is unavailable and the upload forms say so. Keys are
 * fresh ids with an extension, never a name from the upload.
 */
const KEY = /^[0-9a-f-]{36}\.(jpg|png|webp)$/
/** An approved image's derivative (ticket 54): its record's id part, then its width; public only. */
const DERIVATIVE = /^[0-9a-f-]{36}-\d{2,4}\.webp$/
type Area = "private" | "public"

export const mediaStoreAvailable = () => Boolean(process.env.MEDIA_DIR)

const root = () => {
  if (!process.env.MEDIA_DIR) throw new Error("No media store (MEDIA_DIR)")
  return path.resolve(process.env.MEDIA_DIR)
}
const where = (area: Area, key: string) => {
  if (!KEY.test(key) && !(area === "public" && DERIVATIVE.test(key)))
    throw new Error("Not a media key")
  return path.join(root(), area, key)
}

/** Stores a new upload privately; never replaces a file. */
export async function putPrivate(key: string, bytes: Uint8Array) {
  await mkdir(path.join(root(), "private"), { recursive: true, mode: 0o700 })
  await writeFile(where("private", key), bytes, { flag: "wx", mode: 0o600 })
}

export const readStored = (area: Area, key: string) => readFile(where(area, key))

/** Copies an approved file to the public area. */
export async function publish(key: string) {
  await mkdir(path.join(root(), "public"), { recursive: true })
  await copyFile(where("private", key), where("public", key))
}

/** Writes an approved image's derivatives to the public area (ticket 54). */
export async function publishDerivatives(
  key: string,
  files: { width: number; bytes: Uint8Array }[],
) {
  await mkdir(path.join(root(), "public"), { recursive: true })
  await Promise.all(
    files.map((f) => writeFile(where("public", derivativeKey(key, f.width)), f.bytes)),
  )
}

/** Takes a file and its derivatives out of the public area (it stays private). */
export async function unpublish(key: string) {
  const id = path.basename(key, path.extname(key))
  const derived = await readdir(path.join(root(), "public")).catch(() => [] as string[])
  await Promise.all(
    [key, ...derived.filter((name) => name.startsWith(`${id}-`) && DERIVATIVE.test(name))].map(
      (name) => rm(where("public", name), { force: true }),
    ),
  )
}

/** Deletes a file from both areas. */
export const removeStored = (key: string) =>
  Promise.all([rm(where("private", key), { force: true }), unpublish(key)])

/*
 * Ticket 53 (D-070): the claim-evidence store, apart from shop media (in production its own private bucket). Only the
 * app reads it, for an editor's signed link; nothing is ever public. Keys are fresh ids with an extension.
 */
const EVIDENCE_KEY = /^[0-9a-f-]{36}\.(pdf|jpg|png)$/
const evidence = (key: string) => {
  if (!EVIDENCE_KEY.test(key)) throw new Error("Not an evidence key")
  return path.join(root(), "evidence", key)
}

/** Stores a claim document; never replaces a file. */
export async function putEvidence(key: string, bytes: Uint8Array) {
  await mkdir(path.join(root(), "evidence"), { recursive: true, mode: 0o700 })
  await writeFile(evidence(key), bytes, { flag: "wx", mode: 0o600 })
}

export const readEvidence = (key: string) => readFile(evidence(key))

export const removeEvidence = (key: string) => rm(evidence(key), { force: true })

/** The evidence store's files last written before `before` (ms), by name; none when there is no store yet. */
export async function evidenceBefore(before: number) {
  const dir = path.join(root(), "evidence")
  const names = await readdir(dir).catch(() => [] as string[])
  const old = await Promise.all(
    names
      .filter((name) => EVIDENCE_KEY.test(name))
      .map(async (name) => ((await stat(path.join(dir, name))).mtimeMs < before ? name : null)),
  )
  return old.filter((name): name is string => name !== null)
}
