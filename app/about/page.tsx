import type { Metadata } from "next"

import { EditorialArticle } from "@/components/editorial/markdown"
import { readEditorialPage } from "@/lib/editorial"
import { messages } from "@/lib/messages"

// Ticket 17, FR-043: who builds the atlas, how shops get in, what a listing says. Copy: content/pages/about.md.
const page = readEditorialPage("about")

export const metadata: Metadata = {
  alternates: { canonical: "/about" },
  title: messages.nav.about,
  description: page.lede,
}

export default function AboutPage() {
  return <EditorialArticle eyebrow={messages.nav.about} page={page} />
}
