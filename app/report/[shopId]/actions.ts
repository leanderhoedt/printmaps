"use server"

import { headers } from "next/headers"

import { clientIp } from "@/lib/abuse"
import { appDb, publicDb } from "@/lib/db/pool"
import { mailTransport } from "@/lib/mail/transport"
import { reportInput, submitReport, type ReportState } from "@/lib/reports"

// Ticket 38. Next.js checks the request's origin; lib/reports.ts validates every field and the listing (D-040).
export async function report(_previous: ReportState, form: FormData): Promise<ReportState> {
  const shop = form.get("shop")
  return submitReport(
    typeof shop === "string" ? shop : "",
    reportInput(form),
    clientIp(await headers()),
    {
      db: appDb(),
      publicDb: publicDb(),
      transport: mailTransport(),
      hmacSecret: process.env.ABUSE_HMAC_SECRET,
    },
  )
}
