"use client"

import type { ComponentProps } from "react"

import { sendActivity } from "@/components/activity/activity-beacon"
import type { Dimension } from "@/lib/activity-events"

/**
 * A shop's own website link (ticket 44, `external_shop_click`): an ordinary external link that also counts the click,
 * by where it was (an Explore card, a place or capability list, a profile). Nothing about the shop or the visitor is
 * sent.
 */
export function ShopWebsiteLink({
  from,
  onClick,
  ...props
}: ComponentProps<"a"> & { from: Dimension<"external_shop_click"> }) {
  return (
    <a
      {...props}
      onClick={(event) => {
        sendActivity(["external_shop_click", from])
        onClick?.(event)
      }}
    />
  )
}
