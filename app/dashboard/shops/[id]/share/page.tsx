import type { Metadata } from "next"
import Link from "next/link"

import { ShareButtons } from "@/components/shop/share-buttons"
import { SHARE_SIZES, ShareImageLink } from "@/components/shop/share-panel"
import { format, messages } from "@/lib/messages"
import { requireOwnerShop } from "@/lib/owners"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { siteUrl } from "@/lib/site-url"
import { SIZES } from "@/lib/social/cards"
import { backLink, band, cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 55 (FR-027, FR-018; docs/04 flywheel step 3; D-025 share templates): an owner's share kit. Ticket 45's three
// images of the published listing, each previewed exactly as it downloads, and the profile link to copy; no PREPTA or
// marketing opt-in anywhere. The Proxy answers 403 for an account that does not manage the listing; a download is
// counted by the beacon (`data-export`, social_export_created), never with anything of the owner.
const m = messages.owner
const share = messages.share

export const instant = false

export const metadata: Metadata = { title: m.shareKitTitle, robots: NOT_FOR_INDEX }

export default async function ShareKitPage({ params }: PageProps<"/dashboard/shops/[id]/share">) {
  const id = (await params).id
  const shop = await requireOwnerShop(id, `/dashboard/shops/${id}/share`)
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
            <h2 id="link-title" className={cardTitle}>
              {m.linkTitle}
            </h2>
            <ShareButtons title={shop.name} text={shop.name} url={profile} />
            {/* Selectable, so the link can be copied by hand where the clipboard is refused (the toast says so). */}
            <p className="font-mono text-(length:--fs-small) break-all select-all">{profile}</p>
          </section>
          <section aria-labelledby="images-title" className="mt-10">
            <h2 id="images-title" className="t-h2">
              {share.download}
            </h2>
            <ul role="list" className="mt-5 grid items-start gap-6 md:grid-cols-2 xl:grid-cols-3">
              {SHARE_SIZES.map((size) => (
                <li key={size} className={cn(panel, "grid justify-items-start gap-4 p-4")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- the exact PNG the owner downloads */}
                  <img
                    src={`/shops/${shop.slug}/share-image?size=${size}`}
                    width={SIZES[size].width}
                    height={SIZES[size].height}
                    loading="lazy"
                    alt={format(m.previewAlt, { shop: shop.name, size: share.sizes[size] })}
                    className="h-auto max-h-[60vh] w-auto max-w-full border border-border"
                  />
                  <ShareImageLink slug={shop.slug} size={size} />
                </li>
              ))}
            </ul>
            <p className="mt-4 t-caption">{share.help}</p>
          </section>
        </>
      ) : (
        <p className={cn(band, "mt-8 max-w-reading")}>{m.shareKitUnpublished}</p>
      )}
    </main>
  )
}
