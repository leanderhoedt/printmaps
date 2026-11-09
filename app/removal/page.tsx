import { SearchIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"

import { SystemPage } from "@/components/brand/system-page"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"

// Ticket 47 (FR-052.1, docs/05 data subject rights): the footer's way to a removal or privacy request. A request is about
// one listing, so it starts from that listing's page (two interactions from there); ticket 60's /contact links here.
const m = messages.report.removalPage

export const metadata: Metadata = { title: m.title, description: m.lede }

export default function RemovalPage() {
  return (
    <SystemPage eyebrow={messages.report.eyebrow} title={m.title} lede={m.lede}>
      <div className="mt-6 grid max-w-reading gap-4">
        <p>{m.how}</p>
        <p>{m.when}</p>
      </div>
      <Button asChild className="mt-8">
        <Link href="/explore">
          <SearchIcon aria-hidden="true" />
          {m.find}
        </Link>
      </Button>
    </SystemPage>
  )
}
