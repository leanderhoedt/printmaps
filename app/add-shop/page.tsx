import type { Metadata } from "next"
import { cacheLife, cacheTag } from "next/cache"

import { NominationForm } from "@/components/nominations/nomination-form"
import { listCountries } from "@/lib/countries"
import { publicDb } from "@/lib/db/pool"
import { messages } from "@/lib/messages"

// Ticket 26 (FR-020/AM-17, FR-023): anyone suggests a missing print shop without an account. Nothing is public until an
// editor approves it (ticket 32).
export const metadata: Metadata = {
  title: messages.nominate.title,
  description: messages.nominate.lede,
}

/** The countries a nomination can name (ticket 08): they change only with a gazetteer wave, as the facets do. */
async function countries() {
  "use cache"
  cacheLife("hours")
  cacheTag("places")
  return listCountries(publicDb())
}

export default async function AddShopPage() {
  return (
    <main id="main" className="page-container flex-1 py-16 md:py-24">
      <p className="t-label text-muted-foreground">{messages.nominate.eyebrow}</p>
      <NominationForm countries={await countries()} />
    </main>
  )
}
