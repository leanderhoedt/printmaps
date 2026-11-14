"use server"

import { redirect } from "next/navigation"
import { z } from "zod"

import { accountSession } from "@/lib/auth/server"
import { requestClaim } from "@/lib/claims"
import { appDb } from "@/lib/db/pool"
import { ENUMS } from "@/lib/db/types"
import { claimReceivedMail } from "@/lib/mail/templates"
import { mailTransport } from "@/lib/mail/transport"
import { SLUG } from "@/lib/shops/listing-status"
import { getPublishedShop } from "@/lib/shops/profile"
import { siteUrl } from "@/lib/site-url"

// Ticket 33 (FR-025, FR-024): files a claim. The action reads the session itself and validates the form; the database
// checks the session again by its token, files the claim only on a published, unclaimed listing, and decides the
// email-domain and callback signals itself. Errors return to the evidence step by name; a filed claim opens its page.

const ticked = z.literal("on").optional()
const claim = z.object({
  shop: z.uuid(),
  role: z.enum(ENUMS.claim_role),
  updates: z.literal("on"),
  notes: z.string().trim().max(600),
  domainEmail: ticked,
  callback: ticked,
  other: ticked,
})

export async function submitClaim(form: FormData) {
  const slug = z.string().regex(SLUG).safeParse(form.get("slug")).data
  if (!slug) redirect("/explore")
  const evidence = `/shops/${slug}/claim/evidence`
  const account = await accountSession()
  if (!account) redirect(`/login?next=${encodeURIComponent(evidence)}`)
  const input = { notes: "", ...Object.fromEntries(form) }
  const parsed = claim.safeParse(input)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0]
    redirect(`${evidence}?error=${field === "updates" || field === "notes" ? field : "role"}`)
  }
  const shop = await getPublishedShop(slug)
  if (!shop || shop.id !== parsed.data.shop) redirect(`${evidence}?error=unavailable`)
  const d = parsed.data
  const { outcome, claim: filed } = await requestClaim(
    appDb(),
    { userId: account.id, sessionToken: account.sessionToken },
    {
      shop: d.shop,
      role: d.role,
      domainEmail: Boolean(d.domainEmail),
      callback: Boolean(d.callback),
      other: Boolean(d.other),
      notes: d.notes,
      updates: d.updates === "on",
      news: false, // no news mailing exists, so the form does not ask (PR-9, approved by the owner 2026-11-13)
    },
  )
  if (outcome === "exists") redirect(`/dashboard/claims/${filed}`)
  if (outcome !== "done") redirect(`${evidence}?error=${outcome === "invalid" ? "notes" : outcome}`)
  // The decision and its updates go to the account's own, verified address (the consent above is required).
  const page = `/dashboard/claims/${filed}`
  const sent = await mailTransport().send(
    claimReceivedMail(account.email, shop.name, new URL(page, siteUrl()).href),
  )
  redirect(sent.ok ? page : `${page}?mail=failed`)
}
