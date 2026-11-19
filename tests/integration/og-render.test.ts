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
})
