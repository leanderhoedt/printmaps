"use server"

import { headers } from "next/headers"

import { publicDb } from "@/lib/db/public-client"
import { serviceDb } from "@/lib/db/service-client"
import { mailTransport } from "@/lib/mail/transport"
import { nominationInput, submitNomination, type NominationState } from "@/lib/nominations"

// Ticket 26. Next.js checks the request's origin; lib/nominations.ts validates every field (D-040).
export async function nominate(
  _previous: NominationState,
  form: FormData,
): Promise<NominationState> {
  // The first x-forwarded-for entry is the client as the hosting platform saw it (docs/AUTH.md, rate limits).
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
  return submitNomination(nominationInput(form), ip, {
    db: serviceDb(),
    publicDb: publicDb(),
    transport: mailTransport(),
    hmacSecret: process.env.ABUSE_HMAC_SECRET,
  })
}
