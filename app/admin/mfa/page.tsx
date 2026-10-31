import { ShieldCheckIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { ChallengeForm, EnrolForm } from "@/components/admin/mfa-forms"
import { SystemPage } from "@/components/brand/system-page"
import { staffSession } from "@/lib/auth/staff"
import { format, messages } from "@/lib/messages"
import { formatDate } from "@/lib/shops/capability-labels"
import { panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Tickets 16 and 84 (FR-053.4, D-043): adding an authenticator with the operator's set-up code, and the challenge at each
// admin sign-in. Proxy lets only editors and admins reach it; the actions check again.
// Removing or replacing an authenticator is the admin's reset (docs/ROLES.md), never self-service.
export const instant = false
export const metadata: Metadata = { title: messages.admin.mfa.title }

const m = messages.admin.mfa

export default async function MfaPage() {
  const { access, factor } = await staffSession()
  if (access.status === "unavailable") throw new Error("The staff check is unavailable") // Proxy answered 503 first
  if (access.status === "expired") redirect("/login")
  if (access.status === "signed_out" || access.status === "no_role") notFound()

  const [title, lede, form] =
    access.status === "allowed"
      ? [m.title, m.onLede, null]
      : access.enrolled
        ? [m.challengeTitle, m.challengeLede, <ChallengeForm key="challenge" />]
        : [m.enrolTitle, m.enrolLede, <EnrolForm key="enrol" />]

  return (
    <SystemPage eyebrow={messages.admin.eyebrow} title={title} lede={lede}>
      {form}
      {access.status === "allowed" && factor ? (
        <>
          <div className={cn(panel, "mt-8 flex max-w-reading gap-4 p-6")}>
            <ShieldCheckIcon aria-hidden="true" className="size-6 shrink-0 text-cobalt" />
            <div>
              <p className="font-semibold">{m.onTitle}</p>
              <p className="text-muted-foreground">
                {format(m.onBody, { date: formatDate(factor.registeredAt ?? factor.createdAt) })}
              </p>
            </div>
          </div>
          <Link href="/admin" className={cn(underlineLink, "mt-6 inline-block")}>
            {m.back}
          </Link>
        </>
      ) : null}
      <p className="mt-10 max-w-reading text-(length:--fs-small) text-muted-foreground">{m.lost}</p>
    </SystemPage>
  )
}
