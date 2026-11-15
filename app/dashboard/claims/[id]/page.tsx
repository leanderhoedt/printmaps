import { CheckIcon, XIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"

import { ClaimLayout } from "@/components/claim/claim-layout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { accountSession } from "@/lib/auth/server"
import { MAX_DOCUMENTS, ownClaimDocuments, pdfAccepted } from "@/lib/claim-documents"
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
const d = messages.claim.documents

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
  const query = await searchParams
  const mailFailed = query.mail === "failed"
  const upload =
    typeof query.upload === "string" && Object.hasOwn(d.results, query.upload)
      ? (query.upload as keyof typeof d.results)
      : null
  const documents = await ownClaimDocuments(
    appDb(),
    { userId: account.id, sessionToken: account.sessionToken },
    id,
  )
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
      {/* Ticket 53: a private document for the editors, while the claim waits (FR-025). */}
      {claim.status === "pending" || documents?.length ? (
        <section
          id="documents"
          aria-labelledby="documents-title"
          className={cn(panel, "mt-8 grid gap-4 p-6")}
        >
          <h2 id="documents-title" className="t-h3">
            {d.title}
          </h2>
          {/* Ticket 98: PDFs only where a malware scanner is configured; otherwise photos or scans. */}
          <p className="max-w-reading">{pdfAccepted() ? d.lede : d.ledeImages}</p>
          {upload ? (
            <p role="status" className={cn(band, "max-w-reading")}>
              {d.results[upload]}
            </p>
          ) : null}
          {documents?.length ? (
            <ul aria-label={d.listLabel} className="grid gap-1">
              {documents.map((doc) => (
                <li key={doc.id} className="break-words">
                  {doc.fileName}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{d.none}</p>
          )}
          {claim.status === "pending" && (documents?.length ?? 0) < MAX_DOCUMENTS ? (
            <form
              action={`/dashboard/claims/${claim.id}/documents`}
              method="post"
              encType="multipart/form-data"
              className="grid max-w-reading gap-3"
            >
              <div className="grid gap-2">
                <Label htmlFor="document">{d.label}</Label>
                <Input
                  id="document"
                  name="document"
                  type="file"
                  required
                  accept={
                    pdfAccepted()
                      ? ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                      : ".jpg,.jpeg,.png,image/jpeg,image/png"
                  }
                  aria-describedby="document-private"
                />
              </div>
              <p id="document-private" className="t-caption">
                {d.private}
              </p>
              <Button type="submit" variant="secondary" className="justify-self-start">
                {d.submit}
              </Button>
            </form>
          ) : null}
        </section>
      ) : null}
      <Button asChild variant="outline" className="mt-8">
        <Link href={`/shops/${claim.shopSlug}`}>{m.backToProfile}</Link>
      </Button>
    </ClaimLayout>
  )
}
