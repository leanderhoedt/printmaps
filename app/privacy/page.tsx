import type { Metadata } from "next"

import { EditorialArticle } from "@/components/editorial/markdown"
import { readEditorialPage } from "@/lib/editorial"
import { messages } from "@/lib/messages"

// Ticket 60 (FR-002, docs/05): content/pages/privacy.md, a draft marked "Pending legal review" until the owner and counsel
// supply the final text (D-010). No company data is invented: the controller is named when it is confirmed.
const page = readEditorialPage("privacy")

export const metadata: Metadata = {
  alternates: { canonical: "/privacy" },
  title: messages.footer.privacy,
  description: page.lede,
}

export default function PrivacyPage() {
  return <EditorialArticle eyebrow={messages.footer.privacy} page={page} />
}
