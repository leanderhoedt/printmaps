import { DownloadIcon } from "lucide-react"

import { ShareButtons } from "@/components/shop/share-buttons"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"
import { cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * "Share this profile" (ticket 24, FR-018, COPY §7, the approved profile design): the buttons, a text-only card showing
 * exactly what is shared (its link stays selectable, so the panel works without JavaScript or clipboard access), and
 * ticket 45's share images, plain download links to the three sizes.
 */
const m = messages.share

export const SHARE_SIZES = ["post", "story", "link"] as const

/** One share image's download (ticket 45), counted by the beacon on click (ticket 44, social_export_created). */
export function ShareImageLink({
  slug,
  size,
  className,
}: {
  slug: string
  size: (typeof SHARE_SIZES)[number]
  className?: string
}) {
  return (
    <Button asChild variant="outline" className={cn("justify-start", className)}>
      <a href={`/shops/${slug}/share-image?size=${size}&download=1`} download data-export="">
        <DownloadIcon aria-hidden="true" />
        <span className="sr-only">{m.downloadSr}</span>
        {m.sizes[size]}
      </a>
    </Button>
  )
}

export function SharePanel(props: { title: string; text: string; url: string; slug: string }) {
  return (
    <section id="share" aria-labelledby="share-title" className={cn(panel, "p-5")}>
      <h2 id="share-title" className={cardTitle}>
        {m.heading}
      </h2>
      <ShareButtons {...props} />
      <figure className="mt-4 grid gap-1 border-l-2 border-border pl-3 text-(length:--fs-small)">
        <figcaption className="t-label text-muted-foreground">{m.cardLabel}</figcaption>
        <p>{props.text}</p>
        <p className="font-mono break-all select-all">{props.url}</p>
      </figure>
      <div className="mt-4 grid gap-2">
        <p id="share-images" className="text-(length:--fs-small) font-semibold">
          {m.download}
        </p>
        {/* role="list": Safari drops a list's semantics once its markers are styled away. */}
        <ul role="list" aria-labelledby="share-images" className="grid gap-2">
          {SHARE_SIZES.map((size) => (
            <li key={size}>
              <ShareImageLink slug={props.slug} size={size} className="w-full" />
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-3 t-caption">{m.help}</p>
    </section>
  )
}
