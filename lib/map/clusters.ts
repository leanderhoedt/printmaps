// Marker clusters on the live map (ticket 11, COMPONENT-STATES §3 "Cluster"): screen-space geometry only, so it is the
// same for every precision and knows nothing about where a shop really is.

type ScreenPoint = { id: string; x: number; y: number }

/**
 * Groups markers that would overlap: any two closer than `radius` pixels end in one group, directly or through a chain
 * (single linkage), so the groups left on screen never overlap each other. Each group keeps rank order; its first
 * marker leads it, and groups come in the order of their leads. At most 50 markers, so the quadratic pass is fine.
 */
export function groupMarkers(points: ScreenPoint[], radius: number): string[][] {
  const group = points.map((_, i) => i)
  const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i]!)))
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      if (Math.hypot(points[i]!.x - points[j]!.x, points[i]!.y - points[j]!.y) < radius) {
        const [a, b] = [find(i), find(j)]
        group[Math.max(a, b)] = Math.min(a, b) // the lower index, the higher rank, leads
      }
  const byLead = new Map<number, string[]>()
  points.forEach((p, i) => {
    const lead = find(i)
    byLead.set(lead, [...(byLead.get(lead) ?? []), p.id])
  })
  return [...byLead.values()]
}
