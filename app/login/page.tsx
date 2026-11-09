import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"

import { signOut } from "@/app/login/actions"
import { SignInForm, SignInIntro } from "@/components/auth/sign-in-form"
import { ContourField } from "@/components/brand/contour-field"
import { Button } from "@/components/ui/button"
import { safeNext } from "@/lib/auth/redirect"
import { verifiedUser } from "@/lib/auth/server"
import { around, messages } from "@/lib/messages"
import { SITE_ROBOTS } from "@/lib/seo"

// Ticket 07 (FR-024): owners sign in with a one-time email link. Discovery never needs this page. The session is read
// at request time, so it streams in behind Suspense; the fallback is the same heading and lede.
export const metadata: Metadata = {
  title: messages.auth.title,
  robots: { ...SITE_ROBOTS, index: false },
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main id="main" className="page-container flex-1 py-16 md:py-24">
      <p className="t-label text-muted-foreground">{messages.auth.eyebrow}</p>
      <Suspense fallback={<SignInIntro />}>
        <SessionPanel searchParams={searchParams} />
      </Suspense>
    </main>
  )
}

async function SessionPanel({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const user = await verifiedUser()
  const { link, next: raw } = await searchParams
  // Where to go after signing in, such as a claim's evidence step (ticket 33); a same-site path only.
  const next = safeNext(raw, "") || undefined
  if (user && next) redirect(next)
  if (!user)
    return (
      <SignInForm
        linkInvalid={link === "invalid"}
        contour={<ContourField seed="inbox" />}
        next={next}
      />
    )
  const [before, after] = around(messages.auth.signedInBody, "email")
  const signedInAs = `${before}${user.email}${after}`
  return (
    <>
      <SignInIntro title={messages.auth.signedInTitle} lede={signedInAs} />
      <div className="mt-8 flex flex-wrap items-center gap-4">
        {/* Ticket 48: an owner's listings and claims. */}
        <Button asChild>
          <Link href="/dashboard">{messages.owner.signedInLink}</Link>
        </Button>
        <form action={signOut}>
          <Button type="submit" variant="secondary">
            {messages.auth.signOut}
          </Button>
        </form>
      </div>
    </>
  )
}
