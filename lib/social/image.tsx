import "server-only"

import type { ReactElement } from "react"
import { z } from "zod"

import { drawPng, unlessBusy } from "@/lib/og/render"
import { SLUG } from "@/lib/shops/listing-status"
import { getPublishedShop } from "@/lib/shops/profile"

import {
  finishingCard,
  printMapCard,
  SIZES,
  spotlightCard,
  TEMPLATE_SIZES,
  type Template,
} from "./cards"
import { finishingFinder, HEADLINE_MAX, headlineAllowed, printMap } from "./data"
import { creditFits, INSET, shareImage, shareMedia } from "./media"

// Ticket 43: what the editor asks for (a template, a size it comes in, and the city, finishing or shop it needs), checked
// here for the page and the image route alike, and the PNG it makes.

const TERM = /^[a-z0-9_]+$/
export const socialQuery = z.object({
  template: z.enum(["printMap", "finishing", "spotlight"]),
  size: z.enum(["post", "story", "link"]),
  place: z.string().regex(SLUG).optional(),
  process: z.string().regex(TERM).default("digital"),
  finishing: z.string().regex(TERM).optional(),
  shop: z.string().regex(SLUG).optional(),
  number: z.coerce.number().int().min(1).max(99).default(1),
  headline: z.string().trim().max(HEADLINE_MAX).default(""),
  agreed: z.literal("1").optional(),
  /** Ticket 63: a spotlight's licensed image, by its id: one of the shop's images allowed for share assets. */
  media: z.string().uuid().optional(),
})
export type SocialQuery = z.infer<typeof socialQuery>

/**
 * invalid: a missing or wrong field; headline: a figure or words the brand never says; agreed: a spotlight without the
 * shop's permission (methodology); empty: nothing published to count; media: the chosen image is not (or no longer) one
 * the shop allows in share images; credit: its credit line is too long to show whole on the template.
 */
export type SocialError = "invalid" | "headline" | "agreed" | "empty" | "media" | "credit"

/** Per template: the subject it needs, and its card from live data (null when nothing published matches). */
const TEMPLATES: Record<
  Template,
  {
    subject: (q: SocialQuery) => string | undefined
    card: (
      q: SocialQuery,
      headline: string | null,
    ) => Promise<ReactElement | "media" | "credit" | null>
  }
> = {
  printMap: {
    subject: (q) => q.place,
    card: async (q, headline) => {
      const data = await printMap(q.place!, q.process)
      return data && printMapCard(data, q.size, q.number, headline)
    },
  },
  finishing: {
    subject: (q) => q.finishing,
    card: async (q, headline) => {
      const data = await finishingFinder(q.finishing!, q.place ?? null)
      return data && finishingCard(data, q.number, headline)
    },
  },
  spotlight: {
    subject: (q) => q.shop,
    card: async (q, headline) => {
      const shop = await getPublishedShop(q.shop!)
      if (!shop) return null
      if (!q.media) return spotlightCard(shop, q.number, headline)
      // Asked again at each render: only an image the shop allows in share images now (ticket 63).
      const chosen = (await shareMedia(shop.id)).find((m) => m.id === q.media)
      if (chosen && !creditFits(chosen.credit, INSET.spotlight)) return "credit"
      const image = chosen && (await shareImage(chosen))
      return image ? spotlightCard(shop, q.number, headline, image) : "media"
    },
  },
}

/** Reads a query: the request, or why it cannot be drawn. */
export function readSocialQuery(
  raw: Record<string, unknown>,
): { query: SocialQuery } | { error: SocialError } {
  const parsed = socialQuery.safeParse(raw)
  if (!parsed.success) return { error: "invalid" }
  const q = parsed.data
  if (!TEMPLATE_SIZES[q.template].includes(q.size) || !TEMPLATES[q.template].subject(q))
    return { error: "invalid" }
  if (!headlineAllowed(q.headline)) return { error: "headline" }
  if (q.template === "spotlight" && !q.agreed) return { error: "agreed" }
  if (q.media && q.template !== "spotlight") return { error: "invalid" }
  return { query: q }
}

/** The file name a download gets: `print-map-ghent-1080x1350.png`. */
export const socialFileName = (q: SocialQuery) => {
  const { width, height } = SIZES[q.size]
  const name = q.template.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
  return `${name}-${TEMPLATES[q.template].subject(q)}-${width}x${height}.png`
}

/**
 * The card for a valid query, null when nothing published matches, or "media" when the chosen image may not be shown
 * (the page says so before asking for it).
 */
export const socialCard = (q: SocialQuery) => TEMPLATES[q.template].card(q, q.headline || null)

/** The PNG for a valid query, or why there is none. */
export async function socialImage(
  q: SocialQuery,
  headers: Record<string, string> = {},
): Promise<Response | "empty" | "media" | "credit"> {
  const element = await socialCard(q)
  if (!element) return "empty"
  if (element === "media" || element === "credit") return element
  // O-6: within the per-process bound, as every image drawn per request.
  const png = await drawPng(async () => element, SIZES[q.size]).catch(unlessBusy)
  return png instanceof Response
    ? png
    : new Response(png, { headers: { "content-type": "image/png", ...headers } })
}
