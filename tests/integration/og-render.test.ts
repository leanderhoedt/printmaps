import { createElement } from "react"
import { describe, expect, it, vi } from "vitest"

import { ogImage } from "@/lib/og/render"

// N-3 (docs/review/SECURITY-N1-N4-2026-11-19.md): a link preview is drawn once per content; the same content again is
// not drawn; changed content is; at most 256 are kept, the least recently used leaving first.
const card = () =>
  vi.fn(async (text: string) =>
    createElement("div", { style: { display: "flex", fontSize: 40 } }, text),
  )

describe("link previews kept by what they are drawn from (N-3)", () => {
  it("draws a preview once, again when what it shows changes, and answers a revalidated PNG", async () => {
    const first = card()
    const a = await ogImage("test", "one", first)
    const b = await ogImage("test", "one", first)
    expect(first).toHaveBeenCalledTimes(1)
    expect(Buffer.from(await b.arrayBuffer()).equals(Buffer.from(await a.arrayBuffer()))).toBe(true)
    expect(b.headers.get("content-type")).toBe("image/png")
    expect(b.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate")
    const changed = card()
    await ogImage("test", "two", changed)
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it("keeps the 256 most recently used", async () => {
    const oldest = card()
    await ogImage("lru", "0", oldest)
    for (let i = 1; i <= 256; i++) await ogImage("lru", String(i), card())
    await ogImage("lru", "0", oldest)
    expect(oldest).toHaveBeenCalledTimes(2) // pushed out by 256 newer ones, so drawn again
    const recent = card()
    await ogImage("lru", "256", recent)
    expect(recent).not.toHaveBeenCalled()
  }, 60_000)

  it("draws once for requests that arrive while it is drawing", async () => {
    const slow = card()
    await Promise.all(Array.from({ length: 10 }, () => ogImage("burst", "same", slow)))
    expect(slow).toHaveBeenCalledTimes(1)
  })

  it("past the per-process bound (O-6), a request gets 503 with Retry-After, never stored, and the preview is not kept", async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    const held = vi.fn(async (text: string) => {
      await gate
      return createElement("div", { style: { display: "flex", fontSize: 40 } }, text)
    })
    // Two drawing and sixteen waiting, each a different preview, fill the bound.
    const filling = Array.from({ length: 18 }, (_, i) => ogImage("bound", `held ${i}`, held))
    await new Promise((r) => setTimeout(r, 20))
    const turnedAway = await ogImage("bound", "one more", card())
    expect(turnedAway.status).toBe(503)
    expect(turnedAway.headers.get("retry-after")).toBe("10")
    expect(turnedAway.headers.get("cache-control")).toBe("no-store")
    release()
    expect((await Promise.all(filling)).every((r) => r.status === 200)).toBe(true)
    const again = card()
    expect((await ogImage("bound", "one more", again)).status).toBe(200)
    expect(again).toHaveBeenCalledTimes(1) // the refusal was not kept
  })
})
