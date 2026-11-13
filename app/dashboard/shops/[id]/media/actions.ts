"use server"

import { refresh, updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { accountSession } from "@/lib/auth/server"
import { appDb } from "@/lib/db/pool"
import { publicTags } from "@/lib/listings"
import { withdrawMedia } from "@/lib/media/assets"
import { uploadMedia, type UploadState } from "@/lib/media/upload"

// Ticket 50: an owner's uploads and withdrawals. The Proxy has answered 403 on this path for anyone who does not manage
// the listing; each action reads the session itself, and the database checks the session and the membership again.

export async function ownerUpload(_: UploadState, form: FormData): Promise<UploadState> {
  const session = await accountSession()
  if (!session) return { status: "refused" }
  const state = await uploadMedia({ userId: session.id, sessionToken: session.sessionToken }, form)
  if (state.status === "added") refresh() // the list shows it as waiting
  return state
}

export async function ownerWithdraw(form: FormData) {
  const shop = z.uuid().safeParse(form.get("shop")).data
  const session = await accountSession()
  if (!session || !shop) redirect("/dashboard")
  const done = await withdrawMedia(
    appDb(),
    { userId: session.id, sessionToken: session.sessionToken },
    String(form.get("media") ?? ""),
  )
  if (done && done !== "gone" && done.wasPublic)
    for (const tag of publicTags(done.shop)) updateTag(tag)
  redirect(`/dashboard/shops/${shop}/media?done=withdrawn`)
}
