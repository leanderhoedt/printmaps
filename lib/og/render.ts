import "server-only"

import { createHash } from "node:crypto"
import { ImageResponse } from "next/og"
import type { ReactElement } from "react"

import { Busy, drawing, turnedAway } from "./drawing"
import { OG_SIZE, ogFonts } from "./image"

/**
 * An image drawn to PNG bytes, within the per-process bound (O-6, ./drawing.ts): the whole drawing happens here, not
 * later while a response streams, so the bound covers it.
 */
export const drawPng = (
  element: () => Promise<ReactElement>,
  size: { width: number; height: number },
) =>
  drawing(
    async () =>
      new Uint8Array(
        await new ImageResponse(await element(), { ...size, fonts: await ogFonts() }).arrayBuffer(),
      ),
  )

/** An image route's answer when it was turned away (Busy); anything else is rethrown to Next.js's error handling. */
const unlessBusy = (error: unknown) => {
  if (error instanceof Busy) return turnedAway()
  throw error
}

/**
 * A PNG answer drawn within the bound, or the turned-away answer. Everything heavy goes in `element` (a licensed image's
 * decoding and resizing too), so a request turned away has done none of it; `headers` are read once it is drawn.
 */
export async function pngResponse(
  element: () => Promise<ReactElement>,
  size: { width: number; height: number },
  headers: () => Record<string, string> = () => ({}),
) {
  const png = await drawPng(element, size).catch(unlessBusy)
  return png instanceof Response
    ? png
    : new Response(png, { headers: { "content-type": "image/png", ...headers() } })
}

// N-3 (owner 2026-11-19; docs/review/SECURITY-N1-N4-2026-11-19.md): a link preview takes about 65 ms to draw and one
// process draws about 60 a second. Its data is read live on every request (ticket 102), so the PNG is kept under a
// hash of the data it is drawn from: the same preview again costs only that read, a changed listing has a new key,
// and a suppressed or removed one is a 404 before this is asked, so nothing stale is served. Requests that arrive while
// a preview is being drawn share that drawing. Share images (which can carry licensed photos) are not kept.
// ponytail: one process's memory, the 256 most recent previews (about 15 MB); a shared store if traffic ever needs it.
const KEEP = 256
const kept = new Map<string, Promise<Uint8Array<ArrayBuffer>>>()

/** The preview of `kind` drawn from `data` (everything the card shows): kept, being drawn, or drawn now. */
export async function ogImage<T>(kind: string, data: T, draw: (data: T) => Promise<ReactElement>) {
  const key = createHash("sha256")
    .update(JSON.stringify([kind, data]))
    .digest("base64url")
  let png = kept.get(key)
  if (png)
    kept.delete(key) // moved to the end below: the least recently used leaves first
  else png = drawPng(() => draw(data), OG_SIZE)
  kept.set(key, png)
  if (kept.size > KEEP) kept.delete(kept.keys().next().value!)
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = await png
  } catch (error) {
    if (kept.get(key) === png) kept.delete(key) // a failed or turned-away drawing is not kept
    return unlessBusy(error)
  }
  // Revalidated on every use, as Next.js answers a dynamic image: a suppression reaches every preview at once.
  return new Response(bytes, {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=0, must-revalidate" },
  })
}
