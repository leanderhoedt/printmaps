"use server"

import { refresh, updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { publicTags } from "@/lib/listings"
import { decideMedia } from "@/lib/media/assets"
import { uploadMedia, type UploadState } from "@/lib/media/upload"

// Ticket 50 (FR-016, FR-034): an editor's upload and the media decisions. Each action reads the staff decision itself
// (Proxy and the page are not trusted here); the database checks the role and the stepped-up session again.

async function staff() {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin")
  return { userId: user.id, sessionToken }
}

export async function staffUpload(_: UploadState, form: FormData): Promise<UploadState> {
  const state = await uploadMedia(await staff(), form)
  if (state.status === "refused") redirect("/admin/mfa")
  if (state.status === "added") refresh()
  return state
}

const decision = z.object({
  media: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().max(500).default(""),
})

/** Approves or rejects a waiting image; an approval reaches the listing's public pages at once. */
export async function decideMediaAction(form: FormData) {
  const actor = await staff()
  const parsed = decision.safeParse(Object.fromEntries(form))
  if (!parsed.success) redirect("/admin/media?error=gone")
  const done = await decideMedia(
    appDb(),
    actor,
    parsed.data.media,
    parsed.data.decision,
    parsed.data.reason,
  )
  if (!done) redirect("/admin/mfa")
  if (done.status !== "done") redirect(`/admin/media?error=${done.status}`)
  for (const tag of publicTags(done.shop)) updateTag(tag)
  redirect(`/admin/media?done=${parsed.data.decision}`)
}
