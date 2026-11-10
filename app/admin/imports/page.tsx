import Link from "next/link"

import { ImportPreview } from "@/components/admin/import-preview"
import { staffPage } from "@/lib/auth/staff"
import { messages } from "@/lib/messages"
import { backLink } from "@/lib/surface"

// Ticket 52 (FR-036, TEST-SEAMS S10): the import's dry run, for editors and admins with a stepped-up session (the
// admin shell). Approving a checked batch is ticket 57.
export const instant = false

const m = messages.admin.imports

export const metadata = { title: m.title }

export default async function ImportsPage() {
  await staffPage()
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="mt-4 max-w-reading">{m.lede}</p>
      <ImportPreview />
    </main>
  )
}
