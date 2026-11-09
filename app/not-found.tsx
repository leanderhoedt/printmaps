import Link from "next/link"

import { SystemPage } from "@/components/brand/system-page"
import { SearchForm } from "@/components/discovery/search-form"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"

// The one 404 page for unknown, unpublished and suppressed URLs alike (FR-019). Copy from the approved validation set
// (docs/brand/validation/profile/gone.html, D-025; COPY §13), with its search form and Explore link (ticket 08).
export default function NotFound() {
  return (
    <SystemPage
      eyebrow={messages.system.notFoundEyebrow}
      title={messages.system.notFoundTitle}
      lede={messages.system.notFoundLede}
    >
      <SearchForm value="" />
      <Button asChild variant="secondary" className="mt-2">
        <Link href="/explore">{messages.system.notFoundExplore}</Link>
      </Button>
    </SystemPage>
  )
}
