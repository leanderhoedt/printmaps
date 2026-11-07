import { CheckIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"

import { ClaimAside } from "@/components/claim/claim-aside"
import { Button } from "@/components/ui/button"
import { accountSession } from "@/lib/auth/server"
import { ownClaim } from "@/lib/claims"
import { appDb } from "@/lib/db/pool"
import { messages } from "@/lib/messages"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { formatDate } from "@/lib/shops/capability-labels"
import { getPublishedShop } from "@/lib/shops/profile"
import { band, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 33 (FR-025; COPY §8; the approved D-025 claim design): a claim's own page, for its claimant only. The stepper
// Requested → Evidence → Editor review → Decision, and, when another account's request for the same listing is
// pending, the competing-claim notice (never who). Anyone else, or an unknown id, gets the 404. The decision is 39's.
const m = messages.claim

export const instant = false

export const metadata: Metadata = { title: m.receivedTitle, robots: NOT_FOR_INDEX }

type Step = { label: string; detail: string; state: "done" | "current" | "todo" }

function Stepper({ steps }: { steps: Step[] }) {
  return (
    <ol
      aria-label={m.stepsLabel}
      className={cn(panel, "grid grid-cols-2 gap-5 p-5 md:grid-cols-4")}
    >
      {steps.map((step, i) => (
        <li key={step.label} aria-current={step.state === "current" ? "step" : undefined}>
          <span
            aria-hidden="true"
            className={cn(
              "grid size-7 place-items-center rounded-sm border font-mono text-(length:--fs-label)",
              step.state === "done" && "border-ink bg-ink text-paper",
              step.state === "current" && "border-primary bg-primary text-primary-foreground",
              step.state === "todo" && "border-ink bg-card",
            )}
          >
            {step.state === "done" ? <CheckIcon className="size-3.5" /> : i + 1}
          </span>
          <p className="mt-2 font-semibold">{step.label}</p>
          <p className="text-(length:--fs-small) text-muted-foreground">{step.detail}</p>
        </li>
      ))}
    </ol>
  )
}

export default async function ClaimStatusPage({
  params,
  searchParams,
}: PageProps<"/dashboard/claims/[id]">) {
  const raw = (await params).id
  const account = await accountSession()
  if (!account) redirect(`/login?next=${encodeURIComponent(`/dashboard/claims/${raw}`)}`)
  const id = z.uuid().safeParse(raw).data
  if (!id) notFound()
  const claim = await ownClaim(
    appDb(),
    { userId: account.id, sessionToken: account.sessionToken },
    id,
  )
  if (!claim) notFound()
  const shop = await getPublishedShop(claim.shopSlug)
  const mailFailed = (await searchParams).mail === "failed"
  const steps: Step[] = [
    { label: m.steps.requested, detail: formatDate(claim.createdAt.slice(0, 10)), state: "done" },
    { label: m.steps.evidence, detail: m.roles[claim.role], state: "done" },
    {
      label: m.steps.review,
      detail: claim.competing ? m.jointReview : m.inProgress,
      state: "current",
    },
    { label: m.steps.decision, detail: m.noDecision, state: "todo" },
  ]

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-16">
        <div className="max-w-reading">
          <p className="t-label text-muted-foreground">{m.reviewStep}</p>
          <h1 className="t-h1 mt-4">{claim.competing ? m.inReviewTitle : m.receivedTitle}</h1>
          {claim.competing ? (
            <div role="status" className={cn(band, "mt-4 grid gap-1")}>
              <p className="font-semibold">{m.competing}</p>
              <p>{m.competingBody}</p>
            </div>
          ) : (
            <p className="t-lede mt-4">{m.receivedLede}</p>
          )}
          {mailFailed ? (
            <p className="mt-4 text-(length:--fs-small) text-muted-foreground">{m.mailFailed}</p>
          ) : null}
          <div className="mt-8">
            <Stepper steps={steps} />
          </div>
          {claim.competing ? (
            <p className="mt-4 text-(length:--fs-small) text-muted-foreground">
              {m.competingPrivacy}
            </p>
          ) : null}
          <Button asChild variant="outline" className="mt-8">
            <Link href={`/shops/${claim.shopSlug}`}>{m.backToProfile}</Link>
          </Button>
        </div>
        {shop ? <ClaimAside shop={shop} /> : null}
      </div>
    </main>
  )
}
