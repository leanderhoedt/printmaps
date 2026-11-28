import { timingSafeEqual } from "node:crypto"

import { revalidateTag } from "next/cache"
import { NextResponse, type NextRequest } from "next/server"

import { appDb } from "@/lib/db/pool"
import { publicTags } from "@/lib/listings"
import { mailTransport } from "@/lib/mail/transport"
import { purge } from "@/lib/retention"
import { siteUrl } from "@/lib/site-url"
import { report } from "@/lib/monitoring"

/*
 * Ticket 61 (FR-051): the retention job, run every 30 minutes by the scheduler (vercel.json `schedules`, a Vercel
 * Schedule that requests this path: Hobby allows Cron Jobs once a day only, D-082). Only a request carrying
 * `Authorization: Bearer $CRON_SECRET` runs it; without a configured secret it never runs.
 * The answer and the log hold counts only. A listing whose last owner it released loses "Owner claimed": its public pages
 * expire at once (a route cannot use updateTag; `expire: 0` is the same, ADR-0007 amendment of ticket 25).
 */
const answer = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } })

const authorised = (header: string | null, secret: string | undefined) => {
  if (!secret || !header) return false
  const [given, expected] = [Buffer.from(header), Buffer.from(`Bearer ${secret}`)]
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export async function GET(request: NextRequest) {
  if (!authorised(request.headers.get("authorization"), process.env.CRON_SECRET))
    return answer({ error: "unauthorized" }, 401)
  try {
    const { counts, released } = await purge({
      db: appDb(),
      transport: mailTransport(),
      signInUrl: new URL("/login", siteUrl()).href,
    })
    for (const tag of new Set(released.flatMap(publicTags))) revalidateTag(tag, { expire: 0 })
    // Ticket 50: a failed media purge is a failed run for the scheduler, once the caches above are refreshed.
    return answer({ counts }, counts.media_drafts_failed ? 500 : 200)
  } catch (error) {
    report({
      event: "retention_purge_failed",
      part: "all",
      error,
    })
    return answer({ error: "unavailable" }, 503)
  }
}
