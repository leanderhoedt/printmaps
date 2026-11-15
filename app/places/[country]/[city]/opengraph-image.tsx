import { notFound } from "next/navigation"
import { ImageResponse } from "next/og"

import { messages } from "@/lib/messages"
import { listCard, OG_SIZE, ogFonts, placeCardText } from "@/lib/og/image"
import { placeInHouseCount, placePoint, placeShops, plateMarkers } from "@/lib/discovery/search"
import { findPlacePage } from "@/lib/place-pages"

// Ticket 42 (FR-040): a city page's link preview, 1200×630, with the count its page shows (the same query). Where the
// page answers 404 (no such place, or no published shop there) so does the image (proxy.ts, then here); an alias's image
// redirects to the place's, as its page does. Read at request time, like every list (ADR-0007 amendment).
export const alt = messages.og.placeAlt
export const size = OG_SIZE
export const contentType = "image/png"

export default async function Image({
  params,
}: {
  params: Promise<{ country: string; city: string }>
}) {
  const { country, city } = await params
  const place = await findPlacePage(country, city)
  if (!place?.canonical) notFound()
  const { total, demo, shops } = await placeShops(place.slug)
  if (!total) notFound()
  const [point, inHouse] = await Promise.all([
    placePoint(place.slug),
    placeInHouseCount(place.slug),
  ])
  const text = placeCardText(place.name, total, demo, {
    point,
    inHouse,
    markers: plateMarkers(shops),
  })
  return new ImageResponse(await listCard(text), {
    ...OG_SIZE,
    fonts: await ogFonts(),
  })
}
