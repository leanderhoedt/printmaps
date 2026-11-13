import "server-only"

import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"

/*
 * Ticket 50: the media store. Two areas: `private` holds every upload, `public` only approved files (an approval
 * copies one there, a withdrawal or a purge deletes it). This is the local store, on disk under MEDIA_DIR (default
 * `.data/media` from `pnpm db:env`), for development and the tests. No production store is provisioned: the owner
 * approves a provider first, and ticket 54 picks one with the profile's display (docs/03). Without MEDIA_DIR (an app
 * environment, where no disk lasts between requests) the store is unavailable and the upload forms say so. Keys are
 * fresh ids with an extension, never a name from the upload.
 */
const KEY = /^[0-9a-f-]{36}\.(jpg|png|webp)$/
type Area = "private" | "public"

export const mediaStoreAvailable = () => Boolean(process.env.MEDIA_DIR)

const root = () => {
  if (!process.env.MEDIA_DIR) throw new Error("No media store (MEDIA_DIR)")
  return path.resolve(process.env.MEDIA_DIR)
}
const where = (area: Area, key: string) => {
  if (!KEY.test(key)) throw new Error("Not a media key")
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

/** Takes a file out of the public area (it stays private). */
export const unpublish = (key: string) => rm(where("public", key), { force: true })

/** Deletes a file from both areas. */
export const removeStored = (key: string) =>
  Promise.all([rm(where("private", key), { force: true }), unpublish(key)])
