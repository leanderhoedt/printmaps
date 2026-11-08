import { ImageResponse } from "next/og"

import { ogFonts, shopCard } from "@/lib/og/image"
import { getPublishedShop } from "@/lib/shops/profile"
import { shareCard, SIZES } from "@/lib/social/cards"
import { shopMarker } from "@/lib/social/data"

// Ticket 45 (FR-018, FR-040, FR-041): a published shop's share image, from public data only: a post (1080×1350), a
// story (1080×1920) or its link preview (1200×630). The Proxy answers the shared 404 for an unpublished, suppressed or
// unknown slug before this runs (it checks every path under /shops/:slug); the read below is the published projection.
// A download is counted in the browser, by the profile's beacon (ticket 44), not here.
const NOT_FOUND = () =>
  new Response(null, { status: 404, headers: { "cache-control": "no-store" } })

export async function GET(request: Request, { params }: RouteContext<"/shops/[slug]/share-image">) {
  const { slug } = await params
  const url = new URL(request.url)
  const size = url.searchParams.get("size") ?? "post"
  if (size !== "post" && size !== "story" && size !== "link") return NOT_FOUND()
  const shop = await getPublishedShop(slug)
  if (!shop) return NOT_FOUND()
  const { width, height } = SIZES[size]
  const element =
    size === "link" ? await shopCard(shop) : await shareCard(shop, await shopMarker(shop), size)
  return new ImageResponse(element, {
    width,
    height,
    fonts: await ogFonts(),
    headers: {
      "cache-control": "public, max-age=0, must-revalidate",
      ...(url.searchParams.get("download") === "1" && {
        "content-disposition": `attachment; filename="${shop.slug}-${width}x${height}.png"`,
      }),
    },
  })
}
