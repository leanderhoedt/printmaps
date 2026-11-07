"use server"

import { updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { publicTags, publish, restore, setPrecision, suppress } from "@/lib/listings"

// Ticket 25 (FR-035, FR-048, D-043): one Server Action for every listing change. It reads the staff decision itself
// (Proxy and the page are not trusted here), validates the form, and lets the database check the role and this
// session's code again and apply the change only from the state the editor saw. A done change expires the listing's
// public cache tags at once (updateTag: the next request waits for fresh data). The answer is the listing's page with
// what happened; a Server Action has no HTTP status.

const STATUSES = ["draft", "pending", "published", "suppressed"] as const
const PRECISIONS = ["exact", "city", "hidden"] as const
const reason = z.string().trim().min(3).max(500)
const change = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("status"),
    shop: z.uuid(),
    seen: z.enum(STATUSES),
    reason,
  }),
  z.object({
    kind: z.literal("precision"),
    shop: z.uuid(),
    seen: z.enum(PRECISIONS),
    target: z.enum(PRECISIONS),
    reason,
  }),
])

export async function changeListing(form: FormData) {
  const { access, user, sessionId } = await staffSession()
  if (access.status !== "allowed" || !user || !sessionId) redirect("/admin") // Proxy answers 404 or 403 there
  const parsed = change.safeParse(Object.fromEntries(form))
  const shop = z.uuid().safeParse(form.get("shop")).data
  if (!parsed.success) redirect(shop ? `/admin/listings/${shop}?error=invalid` : "/admin/listings")
  const p = parsed.data
  const actor = { userId: user.id, sessionId }
  const db = appDb()
  // The state seen decides the change: a draft or pending listing is published, a published one suppressed, a
  // suppressed one restored.
  const [result, done] =
    p.kind === "precision"
      ? [await setPrecision(db, actor, p.shop, p.seen, p.target, p.reason), "precision"]
      : p.seen === "published"
        ? [await suppress(db, actor, p.shop, p.reason), "suppressed"]
        : p.seen === "suppressed"
          ? [await restore(db, actor, p.shop, p.reason), "restored"]
          : [await publish(db, actor, p.shop, p.seen, p.reason), "published"]
  if (result === "done") for (const tag of publicTags(p.shop)) updateTag(tag)
  redirect(`/admin/listings/${p.shop}?${result === "done" ? `done=${done}` : `error=${result}`}`)
}
