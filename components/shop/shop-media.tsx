import { ContourField } from "@/components/brand/contour-field"
import { LogoMark } from "@/components/brand/logo"
import { format, messages } from "@/lib/messages"
import { derivativeWidths, mediaUrl } from "@/lib/media/names"
import type { ShopMedia } from "@/lib/shops/profile"
import { cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

const m = messages.profile

/*
 * Ticket 54 (FR-016; COMPONENT-STATES §3 "Media"): the profile's approved logos and photos, each with its alt text and
 * credit (the credit line as given, or the rights holder), served as the WebP derivatives made at approval with their
 * widths, so the browser picks the size (no image optimiser whose cache would outlive a takedown). Without any, the
 * branded placeholder: never stock or invented shop photography.
 */
export function ShopMediaCard({ media, seed }: { media: ShopMedia[]; seed: string }) {
  return (
    <section aria-labelledby="photos" className={cn(panel, "p-5")}>
      <h2 id="photos" className={cardTitle}>
        {m.photosTitle}
      </h2>
      {media.length ? (
        <ul className="mt-3 grid gap-4">
          {media.map((item) => {
            const widths = derivativeWidths(item.width)
            const small = widths[0]!
            return (
              <li key={item.id}>
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element -- sized at approval; see above */}
                  <img
                    src={mediaUrl(item.key, small)}
                    srcSet={widths.map((w) => `${mediaUrl(item.key, w)} ${w}w`).join(", ")}
                    sizes="(min-width: 1024px) 22rem, (min-width: 768px) 45vw, 100vw"
                    width={small}
                    height={Math.round((small * item.height) / item.width)}
                    alt={item.alt}
                    loading="lazy"
                    decoding="async"
                    className={cn(
                      "h-auto w-full rounded-md border border-border bg-card",
                      item.kind === "logo" && "max-h-32 w-auto object-contain p-3",
                    )}
                  />
                  <figcaption className="mt-1.5 t-caption text-muted-foreground">
                    {item.credit ?? format(m.mediaHolder, { holder: item.holder ?? "" })}
                  </figcaption>
                </figure>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="relative mt-3 grid min-h-48 place-content-center justify-items-center gap-2 overflow-hidden rounded-md border border-border p-6 text-center">
          <ContourField seed={seed} />
          <LogoMark className="relative" />
          <p className="relative font-semibold">{m.noPhotosTitle}</p>
          <p className="relative t-caption">{m.noPhotosBody}</p>
        </div>
      )}
    </section>
  )
}
