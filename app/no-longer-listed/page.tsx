import type { Metadata } from "next"
import Link from "next/link"

import { SystemPage } from "@/components/brand/system-page"
import { SearchForm } from "@/components/discovery/search-form"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"

// Ticket 31 (FR-019): what an archived listing's address shows, with a 410 that proxy.ts sets (it sends this page's
// body). It names no shop, so it says nothing about which listing was there; like the 404 page, a search and Explore.
export const metadata: Metadata = {
  title: messages.system.goneTitle,
  robots: { index: false },
}

export default function NoLongerListed() {
  return (
    <SystemPage
      eyebrow={messages.system.goneEyebrow}
      title={messages.system.goneTitle}
      lede={messages.system.goneLede}
    >
      <SearchForm value="" />
      <Button asChild variant="secondary" className="mt-2">
        <Link href="/explore">{messages.system.notFoundExplore}</Link>
      </Button>
    </SystemPage>
  )
}
