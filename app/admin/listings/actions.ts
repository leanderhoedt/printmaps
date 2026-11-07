"use server"

import { updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { ENUMS } from "@/lib/db/types"
import { CHANGEABLE, changeStatus, publicTags, setPrecision, STATUS_CHANGE } from "@/lib/listings"

// Ticket 25 (FR-035, FR-048, D-043): one Server Action for every listing change. It reads the staff decision itself
// (Proxy and the page are not trusted here), validates the form, and lets the database check the role and this live,
// stepped-up session again and apply the change only from the state the editor saw. A done change expires the
// listing's public cache tags at once (updateTag: the next request waits for fresh data). The answer is the listing's
// page with what happened; a Server Action has no HTTP status.

const reason = z.string().trim().min(3).max(500)
const change = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("status"),
    shop: z.uuid(),
    seen: z.enum(CHANGEABLE),
    reason,
  }),
  z.object({
    kind: z.literal("precision"),
    shop: z.uuid(),
    seen: z.enum(ENUMS.location_precision),
    target: z.enum(ENUMS.location_precision),
    reason,
  }),
])

export async function changeListing(form: FormData) {
  const { access, user, sessionToken } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionToken) redirect("/admin") // Proxy answers 404 or 403 there
  const parsed = change.safeParse(Object.fromEntries(form))
  const shop = z.uuid().safeParse(form.get("shop")).data
  if (!parsed.success) redirect(shop ? `/admin/listings/${shop}?error=invalid` : "/admin/listings")
  const p = parsed.data
  const actor = { userId: user.id, sessionToken }
  const result =
    p.kind === "status"
      ? await changeStatus(appDb(), actor, p.shop, p.seen, p.reason)
      : await setPrecision(appDb(), actor, p.shop, p.seen, p.target, p.reason)
  if (result === "done") for (const tag of publicTags(p.shop)) updateTag(tag)
  const done = p.kind === "status" ? STATUS_CHANGE[p.seen] : "precision"
  redirect(`/admin/listings/${p.shop}?${result === "done" ? `done=${done}` : `error=${result}`}`)
}
