import type { Metadata } from "next"

import { SystemPage } from "@/components/brand/system-page"
import { MarkdownBody } from "@/components/editorial/markdown"
import { LogoDownloads } from "@/components/press/logo-downloads"
import { readEditorialPage } from "@/lib/editorial"
import { messages } from "@/lib/messages"

// Ticket 46, FR-044: the press kit. Copy: content/pages/press.md; logo files: lib/press.ts.
const page = readEditorialPage("press")

export const metadata: Metadata = {
  alternates: { canonical: "/press" },
  title: page.title,
  description: page.lede,
}

export default function PressPage() {
  return (
    <SystemPage eyebrow={messages.footer.press} title={page.title} lede={page.lede}>
      <MarkdownBody tokens={page.body} />
      <LogoDownloads />
    </SystemPage>
  )
}
