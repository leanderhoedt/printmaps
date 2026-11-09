import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { ReportForm } from "@/components/report/report-form"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { publicDb } from "@/lib/db/pool"
import { ENUMS } from "@/lib/db/types"
import { format, messages } from "@/lib/messages"
import { reportTarget } from "@/lib/reports"
import { band } from "@/lib/surface"
import { NOT_FOR_INDEX } from "@/lib/seo"

// Ticket 38 (FR-021, FR-035; COPY §7; spec §8 scenario 4): anyone suggests a correction to a published listing or
// reports a problem with it, without an account. Nothing on the listing changes until an editor decides. The Proxy
// answers 404 for an id that is not a published listing.
const m = messages.report
const KINDS = ENUMS.report_kind

// Rendered whole before it is sent, so a listing unpublished since the Proxy's check is a real 404.
export const instant = false

export async function generateMetadata({
  params,
}: PageProps<"/report/[shopId]">): Promise<Metadata> {
  const shop = await reportTarget(publicDb(), (await params).shopId)
  return { title: shop ? `${m.title}: ${shop.name}` : m.title, robots: NOT_FOR_INDEX }
}

export default async function ReportPage({ params, searchParams }: PageProps<"/report/[shopId]">) {
  const id = (await params).shopId
  const query = await searchParams
  const kind = KINDS.find((k) => k === query.kind) ?? "correction"
  const removal = kind === "removal_privacy"
  const title = removal ? m.removalTitle : m.title
  const shop = await reportTarget(publicDb(), id)
  if (!shop) notFound()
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
            <BreadcrumbPage>{title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <p className="t-label mt-8 text-muted-foreground">{m.eyebrow}</p>
      <h1 className="t-h1 mt-4 break-words">{title}</h1>
      <p className="t-lede mt-4 max-w-reading break-words">
        {format(removal ? m.removalLede : m.lede, { shop: shop.name })}
      </p>
      <p className={`mt-6 max-w-reading text-(length:--fs-small) ${band}`}>{m.notice}</p>
      {/* A link may open a kind directly: a profile's removal request (ticket 47, two interactions). */}
      <ReportForm shop={{ id, slug: shop.slug }} kind={kind} />
    </main>
  )
}
