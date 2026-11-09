import type { Metadata } from "next"

import { EditorialArticle } from "@/components/editorial/markdown"
import { readEditorialPage } from "@/lib/editorial"
import { messages } from "@/lib/messages"

// Ticket 60 (FR-002): content/pages/terms.md, a draft marked "Pending legal review" until the owner and counsel supply
// the final text (D-010). No company data is invented.
const page = readEditorialPage("terms")

export const metadata: Metadata = {
  alternates: { canonical: "/terms" },
  title: messages.footer.terms,
  description: page.lede,
}

export default function TermsPage() {
  return <EditorialArticle eyebrow={messages.footer.terms} page={page} />
}
