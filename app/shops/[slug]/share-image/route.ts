import { shopCard } from "@/lib/og/image"
import { drawPng, unlessBusy } from "@/lib/og/render"
import { getPublishedShop } from "@/lib/shops/profile"
import { shareCard, SIZES } from "@/lib/social/cards"
import { shopMarker } from "@/lib/social/data"
import { creditFits, INSET, shareImage, shareMedia } from "@/lib/social/media"

// Ticket 45 (FR-018, FR-040, FR-041): a published shop's share image, from public data only: a post (1080×1350), a
// story (1080×1920) or its link preview (1200×630). The Proxy answers the shared 404 for an unpublished, suppressed or
// unknown slug before this runs (it checks every path under /shops/:slug); the read below is the published projection.
// A download is counted in the browser, by the profile's beacon (ticket 44), not here. Ticket 63: a post or story shows
// the shop's first image allowed for share assets (a logo before a photo) whose credit fits whole, with it, asked on every render; an
// image with one is never stored by a cache (`private, no-store`, ADR-0011), so a takedown reaches the next request.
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
  // The first whose credit shows whole at this size; none, and the card is as before.
  const first =
    size === "link"
      ? undefined
      : (await shareMedia(shop.id)).find((m) => creditFits(m.credit, INSET[size]))
  const image = first ? await shareImage(first) : null
  // O-6: drawn on every request (an image with a licensed photo is never kept), so within the per-process bound.
  const png = await drawPng(
    async () =>
      size === "link"
        ? shopCard(shop)
        : shareCard(shop, await shopMarker(shop), size, image),
    { width, height },
  ).catch(unlessBusy)
  if (png instanceof Response) return png
  return new Response(png, {
    headers: {
      "content-type": "image/png",
      "cache-control": image ? "private, no-store" : "public, max-age=0, must-revalidate",
      ...(url.searchParams.get("download") === "1" && {
        "content-disposition": `attachment; filename="${shop.slug}-${width}x${height}.png"`,
      }),
    },
  })
}
