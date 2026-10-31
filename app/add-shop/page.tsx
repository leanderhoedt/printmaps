import type { Metadata } from "next"

import { NominationForm } from "@/components/nominations/nomination-form"
import { messages } from "@/lib/messages"

// Ticket 26 (FR-020/AM-17, FR-023): anyone suggests a missing print shop without an account. Nothing is public until an
// editor approves it (ticket 32).
export const metadata: Metadata = {
  title: messages.nominate.title,
  description: messages.nominate.lede,
}

export default function AddShopPage() {
  return (
    <main id="main" className="page-container flex-1 py-16 md:py-24">
      <p className="t-label text-muted-foreground">{messages.nominate.eyebrow}</p>
      <NominationForm />
    </main>
  )
}
