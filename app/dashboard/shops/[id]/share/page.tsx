import { DownloadIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { ShareButtons } from "@/components/shop/share-buttons"
import { Button } from "@/components/ui/button"
import { accountSession } from "@/lib/auth/server"
import { appDb } from "@/lib/db/pool"
import { format, messages } from "@/lib/messages"
import { ownerShops } from "@/lib/owners"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { siteUrl } from "@/lib/site-url"
import { SIZES } from "@/lib/social/cards"
import { backLink, band, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 55 (FR-027, FR-018; docs/04 flywheel step 3; D-025 share templates): an owner's share kit. Ticket 45's three
// images of the published listing, each previewed exactly as it downloads, and the profile link to copy; no PREPTA or
// marketing opt-in anywhere. The Proxy answers 403 for an account that does not manage the listing; a download is
// counted by the beacon (`data-export`, social_export_created), never with anything of the owner.
const m = messages.owner
const s = messages.share

export const instant = false

export const metadata: Metadata = { title: m.shareKitTitle, robots: NOT_FOR_INDEX }

export default async function ShareKitPage({ params }: PageProps<"/dashboard/shops/[id]/share">) {
  const session = await accountSession()
  const id = (await params).id
  if (!session) redirect(`/login?next=/dashboard/shops/${id}/share`)
  const shops = await ownerShops(appDb(), {
    userId: session.id,
    sessionToken: session.sessionToken,
  })
  if (!shops) redirect(`/login?next=/dashboard/shops/${id}/share`)
  const shop = shops.find((x) => x.id === id)
  if (!shop) notFound() // the Proxy has answered 403 already; a membership ended since
  const published = shop.listingStatus === "published"
  const profile = new URL(`/shops/${shop.slug}`, siteUrl()).href

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href={`/dashboard/shops/${shop.id}`} className={backLink}>
        {format(m.backToShop, { shop: shop.name })}
      </Link>
      <h1 className="t-h1 mt-4 break-words">{m.shareKitTitle}</h1>
      <p className="t-lede mt-4 max-w-reading">{m.shareKitLede}</p>
      {published ? (
        <>
          <section
            aria-labelledby="link-title"
            className={cn(panel, "mt-8 grid max-w-reading gap-3 p-6")}
          >
            <h2 id="link-title" className="t-h3">
              {m.linkTitle}
            </h2>
            <p className="text-(length:--fs-small) break-all text-muted-foreground">{profile}</p>
            <ShareButtons title={shop.name} text={shop.name} url={profile} />
          </section>
          <section aria-labelledby="images-title" className="mt-10">
            <h2 id="images-title" className="t-h2">
              {s.download}
            </h2>
            <ul role="list" className="mt-5 grid items-start gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {(["post", "story", "link"] as const).map((size) => {
                const src = `/shops/${shop.slug}/share-image?size=${size}`
                return (
                  <li key={size} className={cn(panel, "grid justify-items-start gap-4 p-4")}>
                    <p className="font-semibold">{s.sizes[size]}</p>
                    {/* eslint-disable-next-line @next/next/no-img-element -- the exact PNG the owner downloads */}
                    <img
                      src={src}
                      width={SIZES[size].width}
                      height={SIZES[size].height}
                      loading="lazy"
                      alt={format(m.previewAlt, { shop: shop.name, size: s.sizes[size] })}
                      className="h-auto max-h-[60vh] w-auto max-w-full border border-border"
                    />
                    <Button asChild variant="secondary">
                      {/* data-export: counted by the beacon on click (ticket 44, social_export_created). */}
                      <a href={`${src}&download=1`} download data-export="">
                        <DownloadIcon aria-hidden="true" />
                        <span className="sr-only">{s.downloadSr}</span>
                        {s.sizes[size]}
                      </a>
                    </Button>
                  </li>
                )
              })}
            </ul>
            <p className="mt-4 t-caption">{s.help}</p>
          </section>
        </>
      ) : (
        <p className={cn(band, "mt-8 max-w-reading")}>{m.shareKitUnpublished}</p>
      )}
    </main>
  )
}
