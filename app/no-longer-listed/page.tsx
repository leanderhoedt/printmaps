import type { Metadata } from "next"
import Link from "next/link"

import { SystemPage } from "@/components/brand/system-page"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"

// Ticket 31 (FR-019): what a closed listing's address shows, with the 410 proxy.ts sets (it sends this page's body).
// The approved validation set's 410 (docs/brand/validation/profile/gone.html, D-025): it names no shop, so it says
// nothing about which listing was there.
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
      <Button asChild className="mt-8">
        <Link href="/explore">{messages.system.goneExplore}</Link>
      </Button>
    </SystemPage>
  )
}
