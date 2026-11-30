"use server"

import { updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { publicTags } from "@/lib/listings"
import { decideMedia } from "@/lib/media/assets"

// Ticket 50 (FR-016, FR-034): the media decisions (an editor's upload goes to ./upload, a Route Handler). Each action
// reads the staff decision itself (Proxy and the page are not trusted here); the database checks the role and the
// stepped-up session again.

async function staff() {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  return { userId: user.id, sessionToken }
}

const decision = z.object({
  media: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().max(500).default(""),
  /** The queue's country filter, kept after the decision (geo-expansion ticket 08). */
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional()
    .catch(undefined),
})

/** Approves or rejects a waiting image; the listing's public pages are refreshed (they show images from ticket 54). */
export async function decideMediaAction(form: FormData) {
  const actor = await staff()
  const parsed = decision.safeParse(Object.fromEntries(form))
  if (!parsed.success) redirect("/admin/media?error=gone")
  const kept = parsed.data.country ? `&country=${parsed.data.country}` : ""
  const done = await decideMedia(
    appDb(),
    actor,
    parsed.data.media,
    parsed.data.decision,
    parsed.data.reason,
  )
  if (!done) redirect("/admin/mfa")
  if (done.status !== "done") redirect(`/admin/media?error=${done.status}${kept}`)
  for (const tag of publicTags(done.shop)) updateTag(tag)
  redirect(`/admin/media?done=${parsed.data.decision}${kept}`)
}
