import { CheckIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { ClaimAside } from "@/components/claim/claim-aside"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { around, format, messages } from "@/lib/messages"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { getPublishedShop } from "@/lib/shops/profile"
import { cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 33 (FR-025, FR-031; COPY §8; the approved D-025 claim design): the entry step of a claim on an unclaimed,
// published listing. What claiming is and is not, and the neutrality line. The Proxy answers 404 for a listing that is
// not published; a claimed one has no claim page.
const m = messages.claim

// Rendered whole before it is sent, so a claimed listing's notFound() is a real 404.
export const instant = false

export async function generateMetadata({
  params,
}: PageProps<"/shops/[slug]/claim">): Promise<Metadata> {
  const shop = await getPublishedShop((await params).slug)
  return { title: format(m.entryTitle, { shop: shop?.name ?? "" }), robots: NOT_FOR_INDEX }
}

export default async function ClaimEntryPage({ params }: PageProps<"/shops/[slug]/claim">) {
  const shop = await getPublishedShop((await params).slug)
  if (!shop || shop.claimStatus !== "unclaimed") notFound()
  const [before, after] = around(m.afterEdits, "label")
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Breadcrumb aria-label={messages.profile.breadcrumb}>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href={`/shops/${shop.slug}`}>{shop.name}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{m.crumb}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-16">
        <div className="max-w-reading">
          <h1 className="t-h1 break-words">{format(m.entryTitle, { shop: shop.name })}</h1>
          <p className="t-lede mt-4">{m.entryLede}</p>
          <section aria-labelledby="claim-after" className={cn(panel, "mt-8 p-6")}>
            <h2 id="claim-after" className={cardTitle}>
              {m.afterTitle}
            </h2>
            <ul className="mt-4 grid gap-3">
              {[
                <>
                  {before}
                  <strong className="font-semibold">{m.ownerReported}</strong>
                  {after}
                </>,
                m.afterShare,
                m.afterLeave,
              ].map((item, i) => (
                <li key={i} className="flex gap-3">
                  <CheckIcon aria-hidden="true" className="mt-1 size-4 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button asChild>
              <Link href={`/shops/${shop.slug}/claim/evidence`}>{m.start}</Link>
            </Button>
            <Link href={`/shops/${shop.slug}`} className={cn("font-medium", underlineLink)}>
              {m.backToProfile}
            </Link>
          </div>
          <p className="mt-5 t-caption">{m.neutrality}</p>
        </div>
        <ClaimAside shop={shop} />
      </div>
    </main>
  )
}
