import { notFound } from "next/navigation"
import { ImageResponse } from "next/og"

import { activeCapability } from "@/lib/capabilities"
import { capabilityShops, plateMarkers } from "@/lib/discovery/search"
import { messages } from "@/lib/messages"
import { capabilityCardText, listCard, OG_SIZE, ogFonts } from "@/lib/og/image"

// Ticket 42 (FR-040): a capability page's link preview, 1200×630, with the count its page shows (the same query). An
// inactive or unknown term is a 404, as its page is. Read at request time, like every list (ADR-0007 amendment).
export const alt = messages.og.capabilityAlt
export const size = OG_SIZE
export const contentType = "image/png"

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const term = await activeCapability((await params).slug)
  if (!term) notFound()
  const { total, demo, shops } = await capabilityShops(term)
  const text = capabilityCardText(term, total, demo, plateMarkers(shops))
  return new ImageResponse(await listCard(text), {
    ...OG_SIZE,
    fonts: await ogFonts(),
  })
}
