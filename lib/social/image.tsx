import "server-only"

import { ImageResponse } from "next/og"
import { z } from "zod"

import { messages } from "@/lib/messages"
import { ogFonts } from "@/lib/og/image"
import { SLUG } from "@/lib/shops/listing-status"

import {
  finishingCard,
  printMapCard,
  SIZES,
  spotlightCard,
  TEMPLATE_SIZES,
  type Template,
} from "./cards"
import { finishingFinder, headlineAllowed, printMap, spotlight } from "./data"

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
  headline: z.string().trim().max(60).default(""),
})
export type SocialQuery = z.infer<typeof socialQuery>

/** invalid: a missing or wrong field; headline: words the brand never says; empty: nothing published to count. */
export type SocialError = "invalid" | "headline" | "empty"

/** Reads a query: the request, or why it cannot be drawn. */
export function readSocialQuery(
  raw: Record<string, unknown>,
): { query: SocialQuery } | { error: SocialError } {
  const parsed = socialQuery.safeParse(raw)
  if (!parsed.success) return { error: "invalid" }
  const q = parsed.data
  const needs: Record<Template, boolean> = {
    printMap: Boolean(q.place),
    finishing: Boolean(q.finishing),
    spotlight: Boolean(q.shop),
  }
  if (!TEMPLATE_SIZES[q.template].includes(q.size) || !needs[q.template])
    return { error: "invalid" }
  if (!headlineAllowed(q.headline)) return { error: "headline" }
  return { query: q }
}

/** The file name a download gets: `print-map-ghent-1080x1350.png`. */
export const socialFileName = (q: SocialQuery) => {
  const { width, height } = SIZES[q.size]
  const subject =
    q.template === "printMap" ? q.place : q.template === "finishing" ? q.finishing : q.shop
  return `${q.template.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}-${subject}-${width}x${height}.png`
}

/** Whether something published matches the query, so the page can say so before asking for the image. */
export async function socialHasData(q: SocialQuery) {
  if (q.template === "printMap") return Boolean(await printMap(q.place!, q.process))
  if (q.template === "finishing")
    return Boolean(await finishingFinder(q.finishing!, q.place ?? null))
  return Boolean(await spotlight(q.shop!))
}

/** The image for a valid query, or "empty" when nothing published matches. */
export async function socialImage(
  q: SocialQuery,
  headers: Record<string, string> = {},
): Promise<ImageResponse | "empty"> {
  const headline = q.headline || null
  const element =
    q.template === "printMap"
      ? await printMap(q.place!, q.process).then(
          (d) => d && printMapCard(d, q.size, q.number, headline),
        )
      : q.template === "finishing"
        ? await finishingFinder(q.finishing!, q.place ?? null).then(
            (d) => d && finishingCard(d, q.number, headline, messages.admin.social.everywhere),
          )
        : await spotlight(q.shop!).then((d) => d && spotlightCard(d, q.number, headline))
  if (!element) return "empty"
  return new ImageResponse(element, { ...SIZES[q.size], fonts: await ogFonts(), headers })
}
