import type { Metadata } from "next"

import { EditorialArticle } from "@/components/editorial/markdown"
import { readEditorialPage } from "@/lib/editorial"
import { messages } from "@/lib/messages"

// Ticket 17, FR-043, FR-011, D-028: inclusion, the complete ranking inputs, label meanings, spotlights, city-level
// distance and its limits, corrections. Copy: content/pages/methodology.md.
const page = readEditorialPage("methodology")

export const metadata: Metadata = {
  alternates: { canonical: "/methodology" },
  title: messages.footer.methodology,
  description: page.lede,
}

export default function MethodologyPage() {
  return <EditorialArticle eyebrow={messages.footer.methodology} page={page} />
}
