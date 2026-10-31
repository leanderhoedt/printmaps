// S6 contour field (DESIGN-TOKENS §5), ported from the approved docs/brand/system/signatures.js: 6–9 nested, slightly
// irregular closed paths, seeded by a slug, so the same slug always draws the same field. Pure and deterministic, so
// server-rendered pages draw it without client code.

function hash(text: string) {
  // FNV-1a
  let h = 2166136261
  for (const ch of text) {
    h ^= ch.codePointAt(0)!
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function rng(seed: number) {
  // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0
    let t = seed
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f1 = (n: number) => Math.round(n * 10) / 10
type Point = [number, number]

/** A closed Catmull-Rom spline through the points, as cubic Bézier path data. */
function closedPath(pts: Point[]) {
  const n = pts.length
  let d = `M${f1(pts[0]![0])} ${f1(pts[0]![1])}`
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map((k) => pts[(i + k + n) % n]!) as [
      Point,
      Point,
      Point,
      Point,
    ]
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])} ${f1(p2[1])}`
  }
  return `${d}Z`
}

/** The rings for a slug: they share one low-frequency shape with a small drift, so neighbours never cross. */
export function contourRings(slug: string, width = 800, height = 500, points = 64) {
  const r = rng(hash(slug))
  const count = 6 + Math.floor(r() * 4)
  const cx = width * (0.32 + r() * 0.36)
  const cy = height * (0.3 + r() * 0.4)
  const harmonics = [2, 3, 5].map((f, k) => ({
    f,
    a: (0.05 + r() * 0.05) / (k + 1),
    p: r() * Math.PI * 2,
  }))
  const stretch = 1.15 + r() * 0.35
  const outer = Math.hypot(width, height) * 0.55
  const rings: Point[][] = []
  for (let i = 1; i <= count; i++) {
    const base = outer * Math.pow(i / count, 1.2)
    const ring: Point[] = []
    for (let j = 0; j < points; j++) {
      const t = (j / points) * Math.PI * 2
      let k = 1
      for (const h of harmonics) k += h.a * Math.sin(h.f * t + h.p + i * 0.08)
      ring.push([cx + Math.cos(t) * base * k * stretch, cy + Math.sin(t) * base * k])
    }
    rings.push(ring)
  }
  return { cx, cy, rings }
}

/** SVG path data for the contour field of a slug, in a `0 0 800 500` view box. */
export const contourPath = (slug: string) => contourRings(slug).rings.map(closedPath).join("")
