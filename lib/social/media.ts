import "server-only"

import sharp from "sharp"

import { publicDb } from "@/lib/db/pool"
import { derivativeKey, derivativeWidths } from "@/lib/media/names"
import { readStored } from "@/lib/media/store"
import { format, messages } from "@/lib/messages"

// Ticket 63 (FR-018, FR-016, FR-041; docs/04): a shop's images that its share images and the social templates may show,
// asked on every render (public_share_media, migration 0044: approved, allowed for share assets, rights recorded,
// published, nothing erased), with their credit. Nothing is kept: a takedown leaves the next render without the image.

export type ShareMedia = {
  id: string
  kind: "logo" | "photo"
  key: string
  width: number
  alt: string
  /** The credit line as given, or the rights holder as a copyright line (as the profile credits it). */
  credit: string
}

/** The listing's share-allowed images: logos first, then photos. */
export async function shareMedia(shopId: string): Promise<ShareMedia[]> {
  const { rows } = await publicDb().query<{
    id: string
    kind: "logo" | "photo"
    key: string
    width: number
    alt: string
    credit: string | null
    holder: string | null
  }>(
    `select id, kind, object_key as key, width, alt_text as alt, credit, holder
     from public.public_share_media($1)`,
    [shopId],
  )
  return rows.map(({ credit, holder, ...m }) => ({
    ...m,
    credit: credit ?? format(messages.profile.mediaHolder, { holder: holder ?? "" }),
  }))
}

/** The insets' sides in px: the spotlight's, a share post's and a story's (lib/social/cards.tsx). */
export const INSET = { spotlight: 260, post: 320, story: 400 } as const
/** The credit's size in the inset, and the lines it may take. */
export const CREDIT = { fontSize: 18, lines: 3 } as const

/**
 * Whether a credit shows in full under an inset `size` px wide (IBM Plex Sans sets about 0.55em a character; words wrap,
 * so this errs towards no). An image whose credit would be cut is not shown: the credit always shows whole (FR-018).
 */
export const creditFits = (credit: string, size: number) =>
  credit.length <= CREDIT.lines * Math.floor(size / (0.55 * CREDIT.fontSize))

/** An image to draw: its public derivative at the inset's double size as a PNG data URL (Satori reads PNG, not WebP), or
 *  null when its file is gone. */
export type ShareImage = { kind: ShareMedia["kind"]; src: string; credit: string }

export async function shareImage(media: ShareMedia): Promise<ShareImage | null> {
  const width = Math.max(...derivativeWidths(media.width))
  try {
    // A derivative the approval made (at most 960 wide); read with sharp's own pixel limit, drawn at most 800 a side.
    const png = await sharp(await readStored("public", derivativeKey(media.key, width)))
      .resize({ width: 800, height: 800, fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer()
    return {
      kind: media.kind,
      src: `data:image/png;base64,${png.toString("base64")}`,
      credit: media.credit,
    }
  } catch {
    return null // no store here, or the file went with its record
  }
}
