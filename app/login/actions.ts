"use server"

import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { auditAccount } from "@/lib/auth/audit"
import { captchaVerifier } from "@/lib/auth/captcha"
import { safeNext } from "@/lib/auth/redirect"
import { appAuth } from "@/lib/auth/server"
import { confirmSignInLink, requestSignInLink, type SignInState } from "@/lib/auth/sign-in"
import { appDb } from "@/lib/db/pool"
import { mailTransport } from "@/lib/mail/transport"

// Ticket 07 (docs/AUTH.md). Server Actions check the request's origin (Next.js); every input is validated here or in
// lib/auth/sign-in.ts.

export async function requestLink(_previous: SignInState, form: FormData): Promise<SignInState> {
  // The first x-forwarded-for entry is the client as the hosting platform saw it (Vercel overwrites the header). Without
  // it, all requests share one rate-limit bucket.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
  return requestSignInLink(
    { email: form.get("email"), captchaToken: form.get("cf-turnstile-response") },
    ip,
    {
      auth: appAuth(),
      db: appDb(),
      transport: mailTransport(),
      siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
      hmacSecret: process.env.ABUSE_HMAC_SECRET,
      captcha: captchaVerifier(),
    },
  )
}

/**
 * The confirm button on /auth/callback. The one-time token is spent here, on a same-origin POST, never on the GET a mail
 * scanner makes. The verified user must be the address the page showed, so a link made for another account cannot sign
 * the visitor in silently.
 */
export async function confirmSignIn(form: FormData) {
  const user = await confirmSignInLink(
    appAuth(),
    { token: form.get("token"), email: form.get("email") },
    await headers(),
  )
  if (!user) redirect("/login?link=invalid")
  // FR-053.6: editor and admin sign-ins are audited; owners' are not kept (docs/05 data minimisation).
  const { rowCount } = await appDb().query(
    "select 1 from public.role_assignments where user_id = $1",
    [user.id],
  )
  if (rowCount) await auditAccount("auth.signed_in", user.id)
  redirect(safeNext(form.get("next")))
}

export async function signOut() {
  await appAuth().api.signOut({ headers: await headers() })
  redirect("/login")
}
