"use server"

import { refresh, updateTag } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { accountSession } from "@/lib/auth/server"
import { proposeCapabilities, type CapabilityChanges } from "@/lib/capability-updates"
import { appDb } from "@/lib/db/pool"
import { ENUMS } from "@/lib/db/types"
import { publicTags } from "@/lib/listings"
import { format, messages } from "@/lib/messages"
import {
  OWNER_FIELDS,
  confirmDetails,
  ownerShop,
  proposalError,
  proposeEdit,
  type OwnerField,
  requestRemoval,
  unclaimShop,
} from "@/lib/owners"
import { report } from "@/lib/monitoring"

// Ticket 48 (FR-026, D-043): an owner's proposal and confirmation. The Proxy has already answered 403 on this page's
// path for anyone who does not manage the listing; each action reads the session itself, validates the form, and the
// database checks the session and the membership again (an action posted from any other path included).

export type ProposalState =
  | { status: "idle" }
  | { status: "done" }
  | { status: "invalid"; error: string; value: string }
  | { status: "refused" | "failed"; value: string }

const shopId = (form: FormData) => z.uuid().safeParse(form.get("shop")).data

export async function propose(_previous: ProposalState, form: FormData): Promise<ProposalState> {
  const value = typeof form.get("value") === "string" ? String(form.get("value")).trim() : ""
  const field = form.get("field") as OwnerField
  const shop = shopId(form)
  if (!shop || !OWNER_FIELDS.includes(field)) return { status: "failed", value }
  const session = await accountSession()
  if (!session) return { status: "refused", value }
  const account = { userId: session.id, sessionToken: session.sessionToken }
  // A phone number is read in the listing's country, and its error names it (geo-expansion ticket 06).
  let listing: Awaited<ReturnType<typeof ownerShop>> | undefined
  try {
    listing = field === "public_phone" ? await ownerShop(appDb(), account, shop) : undefined
  } catch (e) {
    report({ event: "owner_proposal_not_saved", error: e })
    return { status: "failed", value }
  }
  if (listing === null) return { status: "refused", value }
  const error = proposalError(field, value, listing)
  if (error) return { status: "invalid", error, value }
  const outcome = await proposeEdit(appDb(), account, shop, field, value).catch((e: unknown) => {
    report({
      event: "owner_proposal_not_saved",
      error: e,
    })
    return "failed" as const
  })
  // The database's own refusal of the value is the field's error, never "try again".
  if (outcome === "invalid")
    return {
      status: "invalid",
      error:
        field === "public_phone"
          ? format(messages.owner.errors.public_phone, { country: listing!.countryName })
          : messages.owner.errors[field],
      value,
    }
  if (outcome === "erased") return { status: "invalid", error: messages.owner.errors.erased, value }
  if (outcome !== "done") return { status: outcome, value }
  refresh() // the page shows the proposal as waiting
  return { status: "done" }
}

export async function confirm(form: FormData) {
  const shop = shopId(form)
  const session = await accountSession()
  if (!shop || !session) redirect("/dashboard")
  const day = await confirmDetails(
    appDb(),
    { userId: session.id, sessionToken: session.sessionToken },
    shop,
  )
  if (!day) redirect("/dashboard")
  for (const tag of publicTags(shop)) updateTag(tag) // the profile's freshness note
  redirect(`/dashboard/shops/${shop}?done=confirmed`)
}

/** Ticket 49 (FR-028): the owner steps back; with no owner left, the profile's "Owner claimed" goes at once. */
export async function unclaim(form: FormData) {
  const shop = shopId(form)
  const session = await accountSession()
  if (!shop || !session) redirect("/dashboard")
  const unclaimed = await unclaimShop(
    appDb(),
    { userId: session.id, sessionToken: session.sessionToken },
    shop,
  )
  if (unclaimed === null) redirect("/dashboard")
  if (unclaimed) for (const tag of publicTags(shop)) updateTag(tag)
  redirect("/dashboard?done=unclaimed")
}

/** Ticket 49 (FR-028): the owner asks for the listing's removal; an editor decides it in the reports queue. */
export async function requestRemovalAction(form: FormData) {
  const shop = shopId(form)
  const session = await accountSession()
  if (!shop || !session) redirect("/dashboard")
  const why = typeof form.get("why") === "string" ? String(form.get("why")) : ""
  const outcome = await requestRemoval(
    appDb(),
    { userId: session.id, sessionToken: session.sessionToken },
    shop,
    why,
  )
  if (outcome === "refused") redirect("/dashboard")
  redirect(
    `/dashboard/shops/${shop}?${outcome === "done" ? "done=removalRequested" : "error=removal"}`,
  )
}

/**
 * Ticket 51 (FR-026, D-016): the owner's capabilities, one choice per term ("term:<id>": a provision, or empty for not
 * offered), sent for an editor's review. What differs from the listing is kept; nothing is public before approval.
 */
export async function proposeCapabilitiesAction(form: FormData) {
  const shop = shopId(form)
  const session = await accountSession()
  if (!shop || !session) redirect("/dashboard")
  const provision = z.union([z.literal("").transform(() => null), z.enum(ENUMS.provision)])
  const wanted: CapabilityChanges = {}
  for (const [key, value] of form) {
    if (!key.startsWith("term:")) continue
    const parsed = provision.safeParse(value)
    if (!parsed.success) redirect(`/dashboard/shops/${shop}?error=capabilities`)
    wanted[key.slice(5)] = parsed.data
  }
  const outcome = await proposeCapabilities(
    appDb(),
    { userId: session.id, sessionToken: session.sessionToken },
    shop,
    wanted,
  )
  if (outcome === "refused") redirect("/dashboard")
  redirect(
    `/dashboard/shops/${shop}?${
      outcome === "invalid"
        ? "error=capabilities"
        : `done=capabilities${outcome === "sent" ? "Sent" : "Unchanged"}`
    }`,
  )
}
