import { StoreIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"

import { SystemPage } from "@/components/brand/system-page"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"
import { NOT_FOR_INDEX } from "@/lib/seo"

// Ticket 48 (scenario 5): what Proxy answers, with status 403, when a signed-in account opens a listing's owner page,
// or posts to it, without managing that listing. It says nothing about the listing.
const m = messages.owner

export const metadata: Metadata = { title: m.forbiddenTitle, robots: NOT_FOR_INDEX }

export default function OwnerForbiddenPage() {
  return (
    <SystemPage eyebrow={m.eyebrow} title={m.forbiddenTitle} lede={m.forbiddenBody}>
      <Button asChild className="mt-8">
        <Link href="/dashboard">
          <StoreIcon aria-hidden="true" />
          {m.title}
        </Link>
      </Button>
    </SystemPage>
  )
}
