import { InboxIcon } from "lucide-react"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { signOut } from "@/app/login/actions"
import { Button } from "@/components/ui/button"
import { staffSession } from "@/lib/auth/staff"
import { format, messages } from "@/lib/messages"
import { panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 16 (FR-053.3): the admin shell. Queues are listed here as their tickets add them (32, 39 and others).
export const instant = false

const m = messages.admin

export default async function AdminPage() {
  const { access, user } = await staffSession()
  if (access.status === "unavailable") throw new Error("The staff check is unavailable") // Proxy answered 503 first
  // Proxy has answered first; these hold if it ever did not.
  if (access.status === "needs_mfa") redirect("/admin/mfa")
  if (access.status !== "allowed" || !user) notFound()
  const ends = new Date(access.expiresAt * 1000).toISOString().slice(11, 16)
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <p className="t-label text-muted-foreground">{m.eyebrow}</p>
      <h1 className="t-h1 mt-4">{m.shellTitle}</h1>
      <p className="mt-4 max-w-reading">
        {format(m.signedInAs, {
          email: user.email ?? "",
          roles: access.roles.map((r) => m.roles[r]).join(", "),
        })}{" "}
        {format(m.sessionEnds, { time: ends })}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Link href="/admin/mfa" className={underlineLink}>
          {m.mfaLink}
        </Link>
        <form action={signOut}>
          <Button type="submit" variant="secondary">
            {m.signOut}
          </Button>
        </form>
      </div>

      <section aria-labelledby="queues" className="mt-14 section-head">
        <h2 id="queues" className="t-h2">
          {m.queuesTitle}
        </h2>
        <div className={cn(panel, "mt-6 grid max-w-reading justify-items-start gap-2 p-8")}>
          <InboxIcon aria-hidden="true" className="size-8 text-cobalt" strokeWidth={1.5} />
          <p className="font-semibold">{m.queuesEmptyTitle}</p>
          <p className="text-muted-foreground">{m.queuesEmptyBody}</p>
        </div>
      </section>
    </main>
  )
}
