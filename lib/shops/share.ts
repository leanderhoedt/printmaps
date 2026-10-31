import { format, messages } from "@/lib/messages"

import type { Provision } from "./capability-labels"
import type { ShopCapability } from "./profile"

// The text-only share card (ticket 24, FR-018, COPY §7, docs/04): real fields only. The shop's name and place, the
// processes and finishing whose provision is reported (in-house or outsourced, said as reported), and the canonical
// URL, whose profile carries each evidence label. No contact data, no unconfirmed work, no PREPTA.
type Shareable = { name: string; place: string }
type Work = Pick<ShopCapability, "label" | "provision">

const m = messages.share
const GROUPS: [Provision, string][] = [
  ["in_house", m.inHouse],
  ["outsourced", m.outsourced],
]

/** What Share… hands the share sheet: `work` is the capability sheet (processes and finishing). */
export function sharePayload(shop: Shareable, work: Work[], url: string) {
  const groups = GROUPS.flatMap(([provision, template]) => {
    const labels = work.filter((c) => c.provision === provision).map((c) => c.label)
    return labels.length ? [format(template, { capabilities: labels.join(", ") })] : []
  })
  return {
    title: format(m.title, { shop: shop.name, place: shop.place }),
    text: [format(m.text, { shop: shop.name, place: shop.place }), ...groups].join(" "),
    url,
  }
}
