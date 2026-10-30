import { ExternalLinkIcon } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { Missing } from "@/components/shop/missing"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { safeExternalUrl } from "@/lib/external-link"
import { evidenceLabel, provisionLabel } from "@/lib/shops/capability-labels"
import { getPublishedShop } from "@/lib/shops/profile"

// proxy.ts sets the HTTP status before rendering (404 now; 308 and 410 in ticket 31), because the static shell streams
// first (ADR-0007). The page still resolves the listing before rendering its content (no shared App Shell for the
// profile body) and calls notFound() as defence in depth.
export const instant = false

export async function generateMetadata({ params }: PageProps<"/shops/[slug]">): Promise<Metadata> {
  const shop = await getPublishedShop((await params).slug)
  return shop ? { title: `${shop.name}: ${shop.place}` } : {}
}

export default async function ShopProfilePage({ params }: PageProps<"/shops/[slug]">) {
  const shop = await getPublishedShop((await params).slug)
  if (!shop) notFound()
  const website = safeExternalUrl(shop.website)

  return (
    <main id="main" className="page-container flex-1 py-12 md:py-16">
      <p className="t-label text-muted-foreground">Print shop</p>
      <h1 className="t-h1 mt-2">{shop.name}</h1>
      <p className="t-lede mt-3">{[shop.place, shop.postalCode].filter(Boolean).join(" · ")}</p>
      {website ? (
        <Button asChild className="mt-6">
          <a href={website} target="_blank" rel="noopener noreferrer">
            Visit website
            <span className="sr-only"> of {shop.name} (opens in a new tab)</span>
            <ExternalLinkIcon aria-hidden="true" />
          </a>
        </Button>
      ) : null}

      <section aria-labelledby="capabilities" className="mt-12">
        <h2 id="capabilities" className="t-h2">
          Capabilities
        </h2>
        {shop.capabilities.length ? (
          <Table className="mt-4">
            <TableCaption className="sr-only">
              What {shop.name} makes, where it is made and who checked it
            </TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Capability</TableHead>
                <TableHead scope="col">Provision</TableHead>
                <TableHead scope="col">Evidence</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shop.capabilities.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>{c.label}</TableCell>
                  <TableCell>{provisionLabel(c.provision)}</TableCell>
                  <TableCell className="t-caption whitespace-normal">{evidenceLabel(c)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="mt-4">
            <Missing />
          </p>
        )}
      </section>

      <section aria-labelledby="details" className="mt-12">
        <h2 id="details" className="t-h2">
          Details
        </h2>
        {/* COPY §7: missing data is stated, never inferred. */}
        <dl className="mt-4 grid max-w-reading grid-cols-[auto_1fr] gap-x-6 gap-y-3">
          <dt className="t-label text-muted-foreground">About</dt>
          <dd>{shop.description ?? <Missing />}</dd>
          <dt className="t-label text-muted-foreground">Website</dt>
          <dd>{website ? new URL(website).host : <Missing>Website not listed</Missing>}</dd>
          <dt className="t-label text-muted-foreground">Email</dt>
          <dd>{shop.publicEmail ?? <Missing>Not public</Missing>}</dd>
          <dt className="t-label text-muted-foreground">Phone</dt>
          <dd>{shop.publicPhone ?? <Missing>Not public</Missing>}</dd>
        </dl>
      </section>
    </main>
  )
}
