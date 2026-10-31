import { LockKeyholeIcon } from "lucide-react"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { SystemPage } from "@/components/brand/system-page"
import { Button } from "@/components/ui/button"
import { staffSession } from "@/lib/auth/staff"
import { messages } from "@/lib/messages"

// Ticket 16 (D-043): what Proxy answers, with status 403, when an editor or admin opens an /admin page before their
// second factor is set up or entered. Anyone without a role gets the ordinary 404 instead, so error states never reveal
// the admin area (docs/03).
export const instant = false

const m = messages.admin

export default async function AdminForbiddenPage() {
  const { access } = await staffSession()
  if (access.status === "unavailable") throw new Error("The staff check is unavailable") // Proxy answered 503 first
  if (access.status === "allowed") redirect("/admin")
  if (access.status !== "needs_mfa") notFound()
  return (
    <SystemPage eyebrow={m.eyebrow} title={m.mfaRequiredTitle} lede={m.mfaRequiredBody}>
      <Button asChild className="mt-8">
        <Link href="/admin/mfa">
          <LockKeyholeIcon aria-hidden="true" />
          {m.mfaContinue}
        </Link>
      </Button>
    </SystemPage>
  )
}
