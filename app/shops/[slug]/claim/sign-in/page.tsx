import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { SignInForm } from "@/components/auth/sign-in-form"
import { ContourField } from "@/components/brand/contour-field"
import { ClaimLayout } from "@/components/claim/claim-layout"
import { verifiedUser } from "@/lib/auth/server"
import { messages } from "@/lib/messages"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { getPublishedShop } from "@/lib/shops/profile"
import { underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 33 (FR-024, COPY §8, the approved D-025 claim design): step 1 of a claim, the sign-in, beside the listing. The
// same magic-link sign-in as /login (D-037); the mailed link continues to the evidence step. Signed in, it goes there.
const m = messages.claim

export const instant = false

export const metadata: Metadata = { title: m.signInStep, robots: NOT_FOR_INDEX }

export default async function ClaimSignInPage({
  params,
}: PageProps<"/shops/[slug]/claim/sign-in">) {
  const shop = await getPublishedShop((await params).slug)
  if (!shop || shop.claimStatus !== "unclaimed") notFound()
  const evidence = `/shops/${shop.slug}/claim/evidence`
  if (await verifiedUser()) redirect(evidence)
  return (
    <ClaimLayout shop={shop}>
      <p className="t-label text-muted-foreground">{m.signInStep}</p>
      <SignInForm
        linkInvalid={false}
        contour={<ContourField seed="inbox" />}
        next={evidence}
        intro={{ title: m.signInTitle, lede: m.signInLede }}
        hint={m.signInHint}
      />
      <Link
        href={`/shops/${shop.slug}/claim`}
        className={cn("mt-6 inline-block font-medium", underlineLink)}
      >
        {m.back}
      </Link>
    </ClaimLayout>
  )
}
