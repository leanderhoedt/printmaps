// Ticket 102: how far Date.now() (wall clock) and performance.timeOrigin + performance.now() (monotonic) drift apart
// in one long-lived Node process. Prints elapsed seconds and the difference in ms every 10 s.
const t0 = Date.now()
const sample = () => {
  const d = Date.now() - (performance.timeOrigin + performance.now())
  console.log(`${new Date().toISOString()} ${((Date.now() - t0) / 1000).toFixed(0)}s wall-minus-monotonic ${d.toFixed(2)} ms`)
}
sample()
const timer = setInterval(sample, 10_000)
setTimeout(() => { clearInterval(timer); sample() }, Number(process.argv[2] ?? 2100) * 1000)
