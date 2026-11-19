// Ticket 102 (ADR-0007 amendment of 2026-11-19): preloaded into the publishing project's server (playwright.config.ts).
// Its wall clock (Date.now) runs CLOCK_SKEW_MS against its monotonic clock (performance.now), as a long-running process
// can after a clock correction. A cache that compares times from the two keeps a profile rendered less than the shift
// before a change; with this preload such a cache fails any publishing test whose change follows a render that closely.
const wall = Date.now
const skew = Number(process.env.CLOCK_SKEW_MS || 0)
Date.now = () => wall() + skew
