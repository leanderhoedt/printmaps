import { MailIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"

import { SystemPage } from "@/components/brand/system-page"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"
import { underlineLink } from "@/lib/surface"

// Ticket 60 (FR-002, FR-052.1): how to reach the team, and the faster routes for a listing: a correction, or a removal
// or privacy request (also in the footer). CONTACT_EMAIL is read at build time; a deployment's build fails without it
// (next.config.ts), and only the labelled local demo says it is still to come.
const m = messages.system.contact
const address = process.env.CONTACT_EMAIL

export const metadata: Metadata = {
  alternates: { canonical: "/contact" },
  title: m.title,
  description: m.lede,
}

export default function ContactPage() {
  return (
    <SystemPage eyebrow={messages.footer.contact} title={m.title} lede={m.lede}>
      {address ? (
        <Button asChild className="mt-8">
          <a href={`mailto:${address}`}>
            <MailIcon aria-hidden="true" />
            {address}
          </a>
        </Button>
      ) : (
        <p className="mt-6 max-w-reading">{m.pending}</p>
      )}
      <section aria-labelledby="routes" className="mt-12 grid max-w-reading gap-3">
        <h2 id="routes" className="t-h3">
          {m.routesTitle}
        </h2>
        <p>{m.correction}</p>
        <p>
          {m.removal}{" "}
          <Link href="/removal" className={underlineLink}>
            {m.removalLink}
          </Link>
        </p>
        <p>
          {m.press}{" "}
          <Link href="/press" className={underlineLink}>
            {m.pressLink}
          </Link>
        </p>
      </section>
    </SystemPage>
  )
}
