import { ShareButtons } from "@/components/shop/share-buttons"
import { messages } from "@/lib/messages"
import { cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * "Share this profile" (ticket 24, FR-018, COPY §7, the approved profile design): the buttons, and a text-only card
 * showing exactly what is shared. Its link stays selectable, so the panel works without JavaScript or clipboard access.
 * Share images and the phone's sticky Website/Share bar are ticket 45.
 */
const m = messages.share

export function SharePanel(props: { title: string; text: string; url: string }) {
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
      <p className="mt-3 t-caption">{m.help}</p>
    </section>
  )
}
