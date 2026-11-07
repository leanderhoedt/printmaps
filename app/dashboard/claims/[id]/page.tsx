import { CheckIcon, XIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"

import { ClaimLayout } from "@/components/claim/claim-layout"
import { Button } from "@/components/ui/button"
import { accountSession } from "@/lib/auth/server"
import { ownClaim } from "@/lib/claims"
import { appDb } from "@/lib/db/pool"
import { format, messages } from "@/lib/messages"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { formatDate } from "@/lib/shops/capability-labels"
import { getPublishedShop } from "@/lib/shops/profile"
import { band, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 33 (FR-025; COPY §8; the approved D-025 claim design): a claim's own page, for its claimant only. The stepper
// Requested → Evidence → Editor review → Decision, and, when another account's request for the same listing is
// pending, the competing-claim notice (never who). Anyone else, or an unknown id, gets the 404. Ticket 39: the decision,
// with the editor's reason for a rejection (never the internal note), and an ownership a later override ended.
const m = messages.claim

export const instant = false

export const metadata: Metadata = { title: m.stepsLabel, robots: NOT_FOR_INDEX }

/** A rejected decision is its own state (COMPONENT-STATES: error colour and the reason), never a tick. */
type Step = { label: string; detail: string; state: "done" | "current" | "todo" | "rejected" }

function Stepper({ steps }: { steps: Step[] }) {
  return (
    <ol
      aria-label={m.stepsLabel}
      className={cn(panel, "grid grid-cols-2 gap-5 p-5 md:grid-cols-4")}
    >
      {steps.map((step, i) => (
        <li
          key={step.label}
          aria-current={step.state === "current" || step.state === "rejected" ? "step" : undefined}
        >
          <span
            aria-hidden="true"
            className={cn(
              "grid size-7 place-items-center rounded-sm border font-mono text-(length:--fs-label)",
              step.state === "done" && "border-ink bg-ink text-paper",
              step.state === "current" && "border-primary bg-primary text-primary-foreground",
              step.state === "todo" && "border-ink bg-card",
              step.state === "rejected" && "border-destructive bg-card text-destructive",
            )}
          >
            {step.state === "done" ? (
              <CheckIcon className="size-3.5" />
            ) : step.state === "rejected" ? (
              <XIcon className="size-3.5" />
            ) : (
              i + 1
            )}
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
  const decided =
    claim.status !== "pending" && claim.decidedAt ? claim.decidedAt.slice(0, 10) : null
  const steps: Step[] = [
    { label: m.steps.requested, detail: formatDate(claim.createdAt.slice(0, 10)), state: "done" },
    { label: m.steps.evidence, detail: m.roles[claim.role], state: "done" },
    decided
      ? { label: m.steps.review, detail: formatDate(decided), state: "done" }
      : {
          label: m.steps.review,
          detail: claim.competing ? m.jointReview : m.inProgress,
          state: "current",
        },
    decided
      ? {
          label: m.steps.decision,
          detail: format(claim.status === "approved" ? m.approvedOn : m.rejectedOn, {
            date: formatDate(decided),
          }),
          state: claim.status === "approved" ? "done" : "rejected",
        }
      : { label: m.steps.decision, detail: m.noDecision, state: "todo" },
  ]
  const shopName = shop?.name ?? claim.shopSlug
  const title =
    claim.status === "approved"
      ? format(claim.endedAt ? m.endedTitle : m.approvedTitle, { shop: shopName })
      : claim.status === "rejected"
        ? m.rejectedTitle
        : claim.competing
          ? m.inReviewTitle
          : m.receivedTitle

  return (
    <ClaimLayout shop={shop}>
      <p className="t-label text-muted-foreground">{decided ? m.decisionEyebrow : m.reviewStep}</p>
      <h1 className="t-h1 mt-4 break-words">{title}</h1>
      {claim.status === "approved" ? (
        <p className="t-lede mt-4">
          {claim.endedAt
            ? format(m.endedLede, { date: formatDate(claim.endedAt.slice(0, 10)) })
            : m.approvedLede}
        </p>
      ) : claim.status === "rejected" ? (
        <div className={cn(panel, "mt-4 grid gap-1 p-5")}>
          <p className="t-label text-muted-foreground">{m.reasonLabel}</p>
          <p className="break-words">{claim.reason}</p>
        </div>
      ) : claim.competing ? (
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
        <p className="mt-4 text-(length:--fs-small) text-muted-foreground">{m.competingPrivacy}</p>
      ) : null}
      <Button asChild variant="outline" className="mt-8">
        <Link href={`/shops/${claim.shopSlug}`}>{m.backToProfile}</Link>
      </Button>
    </ClaimLayout>
  )
}
