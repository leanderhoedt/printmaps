/**
 * O-6 (owner 2026-11-19): every image drawn per request (share images, link previews, the staff's social images) goes
 * through here, so a burst cannot take a server process's CPU or memory: at most DRAWING at once, WAITING more in turn,
 * each waiting at most `wait` ms; past either bound the request is turned away (Busy: the route answers 503 with
 * Retry-After, never cached). Per process; the platform's per-IP rule on the image routes is LAUNCH-CHECKLIST J.
 */
const DRAWING = 2
const WAITING = 16
const WAIT_MS = 10_000

export class Busy extends Error {}

let running = 0
const queue: (() => void)[] = []

export async function drawing<T>(draw: () => Promise<T>, wait = WAIT_MS): Promise<T> {
  if (running < DRAWING) running++
  else {
    if (queue.length >= WAITING) throw new Busy()
    await new Promise<void>((resolve, reject) => {
      const turn = () => {
        clearTimeout(timer)
        resolve()
      }
      const timer = setTimeout(() => {
        queue.splice(queue.indexOf(turn), 1)
        reject(new Busy())
      }, wait)
      queue.push(turn)
    })
  }
  try {
    return await draw()
  } finally {
    // The place passes to the next in line, or frees.
    const next = queue.shift()
    if (next) next()
    else running--
  }
}

/** The answer to a request turned away: try again shortly; never stored. */
export const busy = () =>
  new Response(null, { status: 503, headers: { "retry-after": "10", "cache-control": "no-store" } })
