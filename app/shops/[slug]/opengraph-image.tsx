import { notFound } from "next/navigation"

import { messages } from "@/lib/messages"
import { OG_SIZE, shopCard } from "@/lib/og/image"
import { ogImage } from "@/lib/og/render"
import { getPublishedShop } from "@/lib/shops/profile"

// Ticket 29 (FR-017, FR-040, FR-049, ADR-0009): a shop's link preview, 1200×630, from its published record only. An
// unknown, unpublished or suppressed slug is the profile's own 404 (K-11); the record is read live, as the profile's
// (ticket 102), so publishing, suppression and precision changes reach the image as they reach the profile.
export const alt = messages.og.shopAlt
export const size = OG_SIZE
export const contentType = "image/png"

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const shop = await getPublishedShop((await params).slug)
  if (!shop) notFound()
  return ogImage(["shop", shop], () => shopCard(shop))
}
