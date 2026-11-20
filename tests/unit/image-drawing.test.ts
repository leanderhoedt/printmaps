import { describe, expect, it } from "vitest"

import { Busy, drawing } from "@/lib/og/drawing"

// O-6 (owner 2026-11-19): images drawn per request are bounded per server process: a few at once, a short queue, and a
// bounded wait; past those the request is told to come back (Busy), so a burst cannot take the server's CPU or memory.

const later = () => {
  let done = () => {}
  const promise = new Promise<void>((resolve) => (done = resolve))
  return { promise, done }
}

describe("drawing", () => {
  it("draws at most two at once; the rest wait their turn, in order", async () => {
    const gates = Array.from({ length: 4 }, later)
    const started: number[] = []
    const runs = gates.map((gate, i) =>
      drawing(async () => {
        started.push(i)
        await gate.promise
        return i
      }),
    )
    await new Promise((r) => setTimeout(r, 10))
    expect(started).toEqual([0, 1])
    gates[0]!.done()
    await runs[0]
    await new Promise((r) => setTimeout(r, 10))
    expect(started).toEqual([0, 1, 2])
    for (const gate of gates) gate.done()
    expect(await Promise.all(runs)).toEqual([0, 1, 2, 3])
  })

  it("past the queue, or past the wait, a request is turned away; a failed drawing frees its place", async () => {
    const gate = later()
    const hold = () => drawing(() => gate.promise)
    const running = [hold(), hold()]
    const queued = Array.from({ length: 16 }, hold)
    await expect(drawing(async () => 1)).rejects.toBeInstanceOf(Busy)
    gate.done()
    await Promise.all([...running, ...queued])

    const slow = later()
    const busy = [drawing(() => slow.promise), drawing(() => slow.promise)]
    await expect(drawing(async () => 1, 20)).rejects.toBeInstanceOf(Busy)
    slow.done()
    await Promise.all(busy)

    await expect(
      drawing(async () => {
        throw new Error("font missing")
      }),
    ).rejects.toThrow("font missing")
    expect(await drawing(async () => "after a failure")).toBe("after a failure")
  })
})
