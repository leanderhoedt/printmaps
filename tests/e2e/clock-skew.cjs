// Ticket 102: preloaded into the publishing project's server (playwright.config.ts). Its wall clock (Date.now) runs
// CLOCK_SKEW_MS behind its monotonic clock (performance.now), as a long-running process can drift or a system clock can
// be corrected. Next.js 16.4.5 stamps "use cache" entries and their tag expirations with the monotonic clock, while its
// file-system cache writes the same tags' expirations with Date.now; a cache that mixes the two keeps a listing's old
// profile after a change. Under this skew that happens on every change, not once in a long run.
const wall = Date.now
const skew = Number(process.env.CLOCK_SKEW_MS || 0)
Date.now = () => wall() + skew
