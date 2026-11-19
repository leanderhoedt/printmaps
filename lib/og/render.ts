import "server-only"

import { createHash } from "node:crypto"
import { ImageResponse } from "next/og"
import type { ReactElement } from "react"

import { OG_SIZE, ogFonts } from "./image"

// N-3 (owner 2026-11-19; docs/review/SECURITY-N1-N4-2026-11-19.md): a link preview costs about 40 ms of CPU to draw
// and one process draws about 60 a second. Its data is read live on every request (ticket 102), so the PNG is kept
// under a hash of everything it is drawn from: the same preview again costs only that read, a changed listing has a new
// key, and a suppressed or removed one is a 404 before this is asked, so nothing stale is served. Share images (which
// can carry licensed photos) are not kept.
// ponytail: one process's memory, the 256 most recent previews (about 15 MB); a shared store if traffic ever needs it.
const KEEP = 256
const kept = new Map<string, Uint8Array<ArrayBuffer>>()

/** The preview drawn from `drawnFrom` (every value the card shows), kept or drawn now. */
export async function ogImage(drawnFrom: unknown, card: () => Promise<ReactElement>) {
  const key = createHash("sha256").update(JSON.stringify(drawnFrom)).digest("base64url")
  let png = kept.get(key)
  if (png)
    kept.delete(key) // moved to the end below: the least recently used leaves first
  else
    png = new Uint8Array(
      await new ImageResponse(await card(), { ...OG_SIZE, fonts: await ogFonts() }).arrayBuffer(),
    )
  kept.set(key, png)
  if (kept.size > KEEP) kept.delete(kept.keys().next().value!)
  // Revalidated on every use, as Next.js answers a dynamic image: a suppression reaches every preview at once.
  return new Response(png, {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=0, must-revalidate" },
  })
}
