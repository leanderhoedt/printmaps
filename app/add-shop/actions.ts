"use server"

import { headers } from "next/headers"

import { clientIp } from "@/lib/abuse"
import { appDb, publicDb } from "@/lib/db/pool"
import { mailTransport } from "@/lib/mail/transport"
import { nominationInput, submitNomination, type NominationState } from "@/lib/nominations"

// Ticket 26. Next.js checks the request's origin; lib/nominations.ts validates every field (D-040).
export async function nominate(
  _previous: NominationState,
  form: FormData,
): Promise<NominationState> {
  const ip = clientIp(await headers())
  return submitNomination(nominationInput(form), ip, {
    db: appDb(),
    publicDb: publicDb(),
    transport: mailTransport(),
    hmacSecret: process.env.ABUSE_HMAC_SECRET,
  })
}
