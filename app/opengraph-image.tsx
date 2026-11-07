import { ImageResponse } from "next/og"

import { messages } from "@/lib/messages"
import { homeCard, OG_SIZE, ogFonts } from "@/lib/og/image"

// Ticket 29 (FR-040, ADR-0009): the home page's link preview, 1200×630, as the approved design (D-025).
export const alt = messages.og.homeAlt
export const size = OG_SIZE
export const contentType = "image/png"

export default async function Image() {
  return new ImageResponse(await homeCard(), { ...OG_SIZE, fonts: await ogFonts() })
}
