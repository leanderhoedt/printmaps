import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Suspense } from "react"

import { confirmSignIn } from "@/app/login/actions"
import { Button } from "@/components/ui/button"
import { normalizeEmail } from "@/lib/auth/sign-in"
import { around, messages } from "@/lib/messages"

// Ticket 07: the link in the sign-in mail opens this page. Opening it changes nothing (mail scanners open links too);
// the button posts the token to `confirmSignIn`. No third-party request, and no referrer, so the token stays here.
export const metadata: Metadata = {
  title: messages.auth.confirmTitle,
  robots: { index: false },
  referrer: "no-referrer",
}

export default function CallbackPage({ searchParams }: PageProps<"/auth/callback">) {
  return (
    <main id="main" className="page-container flex-1 py-16 md:py-24">
      <p className="t-label text-muted-foreground">{messages.auth.eyebrow}</p>
      <h1 className="t-h1 mt-4">{messages.auth.confirmTitle}</h1>
      <Suspense fallback={null}>
        <Confirm searchParams={searchParams} />
      </Suspense>
    </main>
  )
}

async function Confirm({ searchParams }: Pick<PageProps<"/auth/callback">, "searchParams">) {
  const { token_hash: tokenHash, type, email: rawEmail, next } = await searchParams
  const email = normalizeEmail(rawEmail)
  if (
    typeof tokenHash !== "string" ||
    !tokenHash ||
    (type !== "magiclink" && type !== "signup") ||
    !email
  )
    redirect("/login?link=invalid")
  const [before, after] = around(messages.auth.confirmLede, "email")
  return (
    <>
      <p className="t-lede mt-4 max-w-reading">
        {before}
        <strong className="font-semibold">{email}</strong>
        {after}
      </p>
      <form action={confirmSignIn} className="mt-8 grid max-w-reading justify-items-start gap-4">
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="email" value={email} />
        {typeof next === "string" ? <input type="hidden" name="next" value={next} /> : null}
        <Button type="submit">{messages.auth.confirmButton}</Button>
        <p className="text-(length:--fs-small) text-muted-foreground">
          {messages.auth.confirmNote}
        </p>
      </form>
    </>
  )
}
