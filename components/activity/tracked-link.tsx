"use client"

import type { ComponentProps } from "react"

import { sendActivity } from "@/components/activity/activity-beacon"

/**
 * A shop's own website link (ticket 44, `external_shop_click`): an ordinary external link that also counts the click,
 * by where it was (a result card or a profile). Nothing about the shop or the visitor is sent.
 */
export function ShopWebsiteLink({
  from,
  onClick,
  ...props
}: ComponentProps<"a"> & { from: "card" | "profile" }) {
  return (
    <a
      {...props}
      onClick={(event) => {
        sendActivity({ event: "external_shop_click", dimension: from })
        onClick?.(event)
      }}
    />
  )
}
