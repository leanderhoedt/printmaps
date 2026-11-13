import type { Metadata } from "next"
import Link from "next/link"

import { ConfirmSubmit } from "@/components/forms/confirm-submit"
import { MediaUploadForm } from "@/components/media/media-upload-form"
import { AlertBanner } from "@/components/brand/alert-banner"
import { accountSession } from "@/lib/auth/server"
import { appDb } from "@/lib/db/pool"
import { listingMedia } from "@/lib/media/assets"
import { mediaStoreAvailable } from "@/lib/media/store"
import { format, messages } from "@/lib/messages"
import { requireOwnerShop } from "@/lib/owners"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { formatDate } from "@/lib/shops/capability-labels"
import { backLink, cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

import { ownerWithdraw } from "./actions"

// Ticket 50 (FR-016, docs/05 "File upload"): an owner's logo and photos for one listing. Each waits for an editor's
// check of its rights and description; the list shows what was sent, as stored (no location or camera details), and
// its state. The Proxy answers 403 for an account that does not manage the listing.
const m = messages.media
const o = messages.owner

export const instant = false

export const metadata: Metadata = { title: m.title, robots: NOT_FOR_INDEX }

export default async function OwnerMediaPage({
  params,
  searchParams,
}: PageProps<"/dashboard/shops/[id]/media">) {
  const id = (await params).id
  const shop = await requireOwnerShop(id, `/dashboard/shops/${id}/media`)
  const session = (await accountSession())!
  const media =
    (await listingMedia(
      appDb(),
      { userId: session.id, sessionToken: session.sessionToken },
      shop.id,
    )) ?? []
  const query = await searchParams
  const withdrawn = query.done === "withdrawn"
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href={`/dashboard/shops/${shop.id}`} className={backLink}>
        {format(o.backToShop, { shop: shop.name })}
      </Link>
      <h1 className="t-h1 mt-4 break-words">{m.title}</h1>
      <p className="t-lede mt-4 max-w-reading">{m.lede}</p>
      {/* A native post's outcome (before JavaScript loaded). */}
      {query.upload === "added" ? (
        <p role="status" className="mt-6 font-semibold">
          {m.sentNative.added}
        </p>
      ) : query.upload ? (
        <div className="mt-6">
          <AlertBanner>{m.sentNative.other}</AlertBanner>
        </div>
      ) : null}
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        {mediaStoreAvailable() ? (
          <MediaUploadForm
            listing={shop.id}
            endpoint={`/dashboard/shops/${shop.id}/media/upload`}
          />
        ) : (
          <AlertBanner>{m.unavailable}</AlertBanner>
        )}
        <section aria-labelledby="media-list-title" className={cn(panel, "grid gap-4 p-6")}>
          <h2 id="media-list-title" className={cardTitle}>
            {m.listTitle}
          </h2>
          {withdrawn ? <p role="status">{m.withdrawn}</p> : null}
          {query.error === "gone" ? <AlertBanner>{m.withdrawGone}</AlertBanner> : null}
          {media.length ? (
            <ul className="grid gap-4">
              {media.map((item) => (
                <li key={item.id} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a private file, read with the owner's session */}
                  <img
                    src={`/dashboard/shops/${shop.id}/media/${item.id}`}
                    alt={item.altText ?? format(m.imageOf, { name: item.fileName })}
                    className="aspect-square w-24 rounded-md border border-line object-cover"
                  />
                  <div className="grid content-start justify-items-start gap-1">
                    <p className="font-semibold break-words">{item.fileName}</p>
                    <p className="t-label">
                      {m.kinds[item.kind]} · {m.status[item.status]}
                    </p>
                    <p className="text-(length:--fs-small) text-muted-foreground">
                      {format(m.sent, { date: formatDate(item.uploadedAt.slice(0, 10)) })}
                    </p>
                    <form id={`withdraw-${item.id}`} action={ownerWithdraw}>
                      <input type="hidden" name="shop" value={shop.id} />
                      <input type="hidden" name="media" value={item.id} />
                      <ConfirmSubmit
                        form={`withdraw-${item.id}`}
                        label={m.withdraw}
                        title={format(m.withdrawTitle, { name: item.fileName })}
                        body={m.withdrawBody}
                        confirm={m.withdraw}
                        cancel={o.cancel}
                      />
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{m.listEmpty}</p>
          )}
        </section>
      </div>
    </main>
  )
}
