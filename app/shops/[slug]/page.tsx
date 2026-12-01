import {
  ExternalLinkIcon,
  FileCheckIcon,
  KeyRoundIcon,
  UserRoundIcon,
  Share2Icon,
} from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import type { ReactNode } from "react"

import { ProfileOpened } from "@/components/activity/activity-beacon"
import { CapabilitySheet } from "@/components/shop/capability-sheet"
import { Missing } from "@/components/shop/missing"
import { SharePanel } from "@/components/shop/share-panel"
import { ProfileMap } from "@/components/shop/profile-map"
import { ShopMediaCard } from "@/components/shop/shop-media"
import { AtlasPlate } from "@/components/discovery/atlas-plate"
import { PlateFrame } from "@/components/discovery/plate-frame"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { publishedCountries } from "@/lib/countries"
import { publicDb } from "@/lib/db/pool"
import { safeExternalUrl } from "@/lib/external-link"
import { format, messages } from "@/lib/messages"
import { demoShopName } from "@/lib/og/image"
import { evidenceLabel, formatDate } from "@/lib/shops/capability-labels"
import { jsonLdScript, shopJsonLd } from "@/lib/shops/json-ld"
import { phoneDisplay } from "@/lib/shops/phone"
import { sharePayload } from "@/lib/shops/share"
import { getProfileMedia, getPublishedShop, type ShopCapability } from "@/lib/shops/profile"
import { claimSignal, evidenceLog, reviewSignal } from "@/lib/shops/signals"
import { siteUrl } from "@/lib/site-url"
import { band, cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"
import { addressLine, placePath } from "@/lib/places"

// Ticket 09 (FR-014, FR-015, FR-029, FR-042; spec §6; COMPONENT-STATES §4; COPY §6, §7; D-025 profile design): what a
// visitor needs to judge a shop truthfully. Everything comes from the published projections; a missing value is said
// to be missing. proxy.ts sets the HTTP status before rendering (404 now; 308 and 410 in ticket 31), because the static
// shell streams first (ADR-0007). The page still resolves the listing before rendering its content and calls
// notFound() as defence in depth.
export const instant = false

const m = messages.profile
const country = (code: string) => new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code
// Contact values become links only when they are plainly an address or a number, so no stored text can add mail headers
// or other URL parts once owners edit them. A phone number valid in the listing's country shows in international format
// and links its E.164 form (geo-expansion ticket 06, lib/shops/phone.ts); another stored value is shown as text.
const EMAIL = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/

export async function generateMetadata({ params }: PageProps<"/shops/[slug]">): Promise<Metadata> {
  const shop = await getPublishedShop((await params).slug)
  if (!shop) return {}
  const description =
    shop.description ?? format(m.metaDescription, { shop: shop.name, place: shop.place })
  return {
    title: `${shop.name}: ${shop.place}`,
    description,
    alternates: { canonical: `/shops/${shop.slug}` },
    openGraph: {
      title: `${demoShopName(shop)}: ${shop.place} · ${messages.brand.name}`, // COPY §10; N-7
      description,
      url: `/shops/${shop.slug}`,
      type: "website",
    },
  }
}

function CapabilityList({ title, items }: { title: string; items: ShopCapability[] }) {
  return (
    <div className="border-b border-border py-4">
      <h3 className="t-label text-muted-foreground">{title}</h3>
      {items.length ? (
        <ul className="mt-2 grid gap-2">
          {items.map((c) => (
            <li key={c.id}>
              <span className="block">{c.label}</span>
              <span className="t-label text-muted-foreground">{evidenceLabel(c)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2">
          <Missing />
        </p>
      )}
    </div>
  )
}

/** A signal card's icon tile (the approved profile design). */
function SignalIcon({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-sm bg-sage">
      {children}
    </span>
  )
}

export default async function ShopProfilePage({ params }: PageProps<"/shops/[slug]">) {
  const shop = await getPublishedShop((await params).slug)
  if (!shop) notFound()
  const [media, published] = await Promise.all([
    getProfileMedia(shop.id), // never cached: a takedown leaves the page at once
    publishedCountries(publicDb()), // the map's land in front (geo-expansion ticket 18)
  ])
  const website = safeExternalUrl(shop.website)
  const phone = shop.publicPhone ? phoneDisplay(shop.publicPhone, shop.country) : null
  const claim = claimSignal(shop)
  const sheet = shop.capabilities.filter((c) => c.kind === "process" || c.kind === "finishing")
  const review = reviewSignal(shop.capabilities)
  const log = evidenceLog(shop)
  const shared = sharePayload(shop, sheet, new URL(`/shops/${shop.slug}`, siteUrl()).href)
  // Ticket 12 (ADR-0012 §6): as the country writes it, the region where it needs one; no street is stored.
  const where = addressLine(shop.addressFormat, {
    place: shop.place,
    region: shop.region,
    postal: shop.postalCode,
    country: country(shop.country),
  })

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <ProfileOpened slug={shop.slug} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(shopJsonLd(shop, siteUrl().href)) }}
      />
      <Breadcrumb aria-label={m.breadcrumb}>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/explore">{m.explore}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              {/* The place's own page (ticket 40), which links on to the map. */}
              <Link href={placePath(shop.country, shop.placeSlug)}>{shop.place}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{shop.name}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="mt-10 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        <header className="max-w-reading">
          <p className="t-label text-muted-foreground">
            {[
              format(m.number, { n: String(shop.catalogueNumber).padStart(3, "0") }),
              shop.place,
              shop.isDemo && m.demo,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <h1 className="t-h1 mt-4 break-words">{shop.name}</h1>
          <p className="mt-4 text-(length:--fs-body)">{where}</p>
          {shop.precision !== "exact" ? (
            <p className="mt-1 t-caption italic">
              {shop.precision === "city" ? m.cityLevel : m.hidden}
            </p>
          ) : null}
          {shop.description ? <p className="t-lede mt-4">{shop.description}</p> : null}
          <div className="mt-6 flex flex-wrap gap-3">
            {website ? (
              <Button asChild>
                <a data-activity="profile" href={website} target="_blank" rel="noopener noreferrer">
                  {m.visitWebsite}
                  <span className="sr-only"> {format(m.visitWebsiteSr, { shop: shop.name })}</span>
                  <ExternalLinkIcon aria-hidden="true" />
                </a>
              </Button>
            ) : null}
            <Button asChild variant="secondary">
              <a href="#share">
                <Share2Icon aria-hidden="true" />
                {messages.share.masthead}
              </a>
            </Button>
          </div>
        </header>
        {/* Ticket 21 (FR-014, ADR-0005): where the shop is, only as precisely as allowed; a hidden listing has no map. */}
        {shop.marker ? (
          <PlateFrame
            caption={shop.precision === "city" ? `${shop.place} · ${m.cityLevel}` : shop.place}
            className="h-80 md:h-96"
          >
            {/* The static plate: shown at once, kept if the live map never loads. */}
            <AtlasPlate />
            <ProfileMap
              published={published}
              shop={{
                id: shop.id,
                slug: shop.slug,
                name: shop.name,
                place: shop.place,
                position: shop.catalogueNumber,
                lng: shop.marker.lng,
                lat: shop.marker.lat,
                approximate: shop.precision !== "exact",
                placeKm2: shop.precision === "exact" ? null : shop.placeKm2,
                website,
                capabilities: shop.capabilities.slice(0, 2).map((c) => c.label),
              }}
            />
          </PlateFrame>
        ) : null}
      </div>

      {/* Two signals, never merged (spec §6): an approved claim, and the editor's review count. */}
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {claim ? (
          <section aria-labelledby="claimed" className={cn(panel, "flex gap-4 p-5")}>
            <SignalIcon>
              <KeyRoundIcon className="size-4" />
            </SignalIcon>
            <div>
              <h2 id="claimed" className={cardTitle}>
                {m.claimedTitle}
              </h2>
              <p className="t-label text-muted-foreground">
                {format(m.claimedSince, { date: formatDate(claim.since) })}
              </p>
              <p className="mt-3 text-(length:--fs-small)">{m.claimedBody}</p>
            </div>
          </section>
        ) : shop.claimStatus === "unclaimed" ? (
          // Ticket 33: the unclaimed card (spec §6, COPY §7), with the way to claim.
          <section aria-labelledby="unclaimed" className={cn(panel, "flex gap-4 p-5")}>
            <SignalIcon>
              <UserRoundIcon className="size-4" />
            </SignalIcon>
            <div>
              <h2 id="unclaimed" className={cardTitle}>
                {m.unclaimedTitle}
              </h2>
              <p className="t-label text-muted-foreground">{m.unclaimedLabel}</p>
              <p className="mt-3 text-(length:--fs-small)">{m.unclaimedBody}</p>
              <Link
                href={`/shops/${shop.slug}/claim`}
                className={cn(
                  "mt-1 inline-flex min-h-11 items-center text-(length:--fs-small) md:min-h-8",
                  underlineLink,
                )}
              >
                {m.unclaimedLink}
              </Link>
            </div>
          </section>
        ) : null}
        <section aria-labelledby="reviewed" className={cn(panel, "flex gap-4 p-5")}>
          <SignalIcon>
            <FileCheckIcon className="size-4" />
          </SignalIcon>
          <div>
            <h2 id="reviewed" className={cardTitle}>
              {format(m.reviewedTitle, { n: review.reviewed, m: review.listed })}
            </h2>
            <p className="t-label text-muted-foreground">
              {review.latest
                ? format(m.reviewedLatest, { date: formatDate(review.latest) })
                : m.reviewedNone}
            </p>
            <p className="mt-3 text-(length:--fs-small)">
              {review.checked.length
                ? [
                    format(m.reviewedChecked, { capabilities: review.checked.join(", ") }),
                    review.reviewed < review.listed && m.reviewedRest,
                  ]
                    .filter(Boolean)
                    .join(" ")
                : m.reviewedBody}{" "}
              <Link href="/methodology" className={cn("text-link", underlineLink)}>
                {m.howWeCheck}
              </Link>
            </p>
          </div>
        </section>
      </div>

      <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <section aria-labelledby="capabilities" className="section-head">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
              <h2 id="capabilities" className="t-h2">
                {m.sheetTitle}
              </h2>
              <p className="t-caption">{m.sheetLede}</p>
            </div>
            {sheet.length ? (
              <CapabilitySheet shop={shop.name} capabilities={sheet} />
            ) : (
              <p className="mt-4">
                <Missing />
              </p>
            )}
          </section>

          <section aria-labelledby="products" className="mt-14 section-head">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
              <h2 id="products" className="t-h2">
                {m.productsTitle}
              </h2>
              <p className="t-caption">{m.productsLede}</p>
            </div>
            <div className="mt-4 grid gap-x-8 md:grid-cols-2">
              <CapabilityList
                title={m.products}
                items={shop.capabilities.filter((c) => c.kind === "product")}
              />
              <CapabilityList title={m.clientTypes} items={shop.clientTypes} />
            </div>
          </section>

          <section aria-labelledby="sources" className="mt-14 section-head">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
              <h2 id="sources" className="t-h2">
                {m.sourcesTitle}
              </h2>
              <p className="t-caption">{m.sourcesLede}</p>
            </div>
            {log.length ? (
              <ol className="mt-4">
                {log.map((e) => (
                  <li
                    key={`${e.date}-${e.kind}`}
                    className="grid gap-x-6 gap-y-1 border-b border-border py-3 md:grid-cols-[8rem_minmax(0,1fr)]"
                  >
                    <time dateTime={e.date} className="t-label text-muted-foreground">
                      {formatDate(e.date)}
                    </time>
                    <span>
                      <span className="font-semibold">{e.kind}</span> {e.body}
                    </span>
                  </li>
                ))}
              </ol>
            ) : null}
            <p className={cn(band, "mt-6 text-(length:--fs-small)")}>
              {/* Three dates kept apart (D-054, D-058): an editor's check, an approved owner edit, the owner's confirmation. */}
              {format(shop.ownerConfirmedAt ? m.freshnessConfirmed : m.freshness, {
                checked: shop.lastCheckedAt ? formatDate(shop.lastCheckedAt) : m.notYet,
                updated: shop.lastOwnerUpdateAt ? formatDate(shop.lastOwnerUpdateAt) : m.notYet,
                confirmed: shop.ownerConfirmedAt ? formatDate(shop.ownerConfirmedAt) : "",
              })}{" "}
              {m.suggestAsk}{" "}
              <Link href={`/report/${shop.id}`} className={cn("font-semibold", underlineLink)}>
                {m.suggestLink}
              </Link>
            </p>
            {/* Ticket 47 (FR-052.1): a removal or privacy request is two interactions away, this link and Send. */}
            <p className="mt-3 text-(length:--fs-small)">
              <Link
                href={`/report/${shop.id}?kind=removal_privacy`}
                className={cn("inline-flex min-h-11 items-center", underlineLink)}
              >
                {m.removalLink}
              </Link>
            </p>
          </section>
        </div>

        <aside className="grid content-start gap-6">
          <section aria-labelledby="contact" className={cn(panel, "p-5")}>
            <h2 id="contact" className={cardTitle}>
              {m.contactTitle}
            </h2>
            <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-(length:--fs-small)">
              <dt className="t-label text-muted-foreground">{m.website}</dt>
              <dd className="break-words">
                {website ? (
                  <a
                    data-activity="profile"
                    href={website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={underlineLink}
                  >
                    {new URL(website).host}
                    <span className="sr-only">
                      {" "}
                      {format(m.visitWebsiteSr, { shop: shop.name })}
                    </span>
                  </a>
                ) : (
                  <Missing>{m.websiteNotListed}</Missing>
                )}
              </dd>
              <dt className="t-label text-muted-foreground">{m.phone}</dt>
              <dd>
                {!shop.publicPhone ? (
                  <Missing>{m.notPublic}</Missing>
                ) : phone ? (
                  <a href={phone.href} className={underlineLink}>
                    {phone.text}
                  </a>
                ) : (
                  shop.publicPhone
                )}
              </dd>
              <dt className="t-label text-muted-foreground">{m.email}</dt>
              <dd className="break-words">
                {!shop.publicEmail ? (
                  <Missing>{m.notPublic}</Missing>
                ) : EMAIL.test(shop.publicEmail) ? (
                  <a href={`mailto:${shop.publicEmail}`} className={underlineLink}>
                    {shop.publicEmail}
                  </a>
                ) : (
                  shop.publicEmail
                )}
              </dd>
            </dl>
            <p className="mt-4 t-caption">{m.contactNote}</p>
          </section>

          <ShopMediaCard media={media} seed={shop.slug} />

          <SharePanel {...shared} slug={shop.slug} />

          {claim ? <p className={cn(band, "text-(length:--fs-small)")}>{m.claimedNote}</p> : null}
        </aside>
      </div>
    </main>
  )
}
