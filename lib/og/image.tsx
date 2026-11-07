import { readFile } from "node:fs/promises"
import { join } from "node:path"
import type { ReactNode } from "react"

import { isDemoMode } from "@/lib/demo-mode"
import { messages } from "@/lib/messages"
import { evidenceLabel, provisionLabel } from "@/lib/shops/capability-labels"
import type { ShopProfile } from "@/lib/shops/profile"

// Link-preview images (ticket 29, ADR-0009): 1200×630 PNGs drawn by Next.js ImageResponse (Satori) as in the approved
// designs (D-025, docs/brand/screenshots/social/og-{home,shop}-1200x630.png). Satori takes inline styles and flexbox
// only, so the cards are written here rather than reused from the page. Colours come from app/tokens.css and the mark
// from public/brand, read when an image is drawn: no colour of its own. Public data only: no contact data, no point.

export const OG_SIZE = { width: 1200, height: 630 }
const t = messages.og

/** The faces the cards use (ADR-0009: WOFF, as Satori reads no WOFF2). */
export async function ogFonts() {
  // Each path written out, so the build ships exactly these files with the image routes.
  const face = async (name: string, data: Promise<Buffer>, weight: 400 | 500 | 600 | 700) => ({
    name,
    data: await data,
    weight,
    style: "normal" as const,
  })
  const cwd = process.cwd()
  return Promise.all([
    face(
      "Space Grotesk",
      readFile(join(cwd, "app/fonts/space-grotesk-latin-500-normal.woff")),
      500,
    ),
    face(
      "Space Grotesk",
      readFile(join(cwd, "app/fonts/space-grotesk-latin-700-normal.woff")),
      700,
    ),
    face("IBM Plex Sans", readFile(join(cwd, "app/fonts/IBMPlexSans-Regular.woff")), 400),
    face("IBM Plex Sans", readFile(join(cwd, "app/fonts/IBMPlexSans-SemiBold.woff")), 600),
    face("IBM Plex Mono", readFile(join(cwd, "app/fonts/IBMPlexMono-Regular.woff")), 400),
  ])
}

type Palette = Record<
  "paper" | "panel" | "ink" | "muted" | "line" | "vermillionInk" | "ground",
  string
>

/** The brand's colours: the light theme's, and the dark theme's paper as the ground the card sits on. */
async function palette(): Promise<Palette> {
  const css = (await readFile(join(process.cwd(), "app/tokens.css"))).toString()
  const block = (selector: string) => {
    const start = css.indexOf(selector)
    const body = css.slice(start, css.indexOf("}", start))
    return Object.fromEntries(
      [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]!.trim()]),
    )
  }
  const light = block(":root {")
  const dark = block(':root[data-theme="dark"]')
  return {
    paper: light.paper!,
    panel: light.panel!,
    ink: light.ink!,
    muted: light.muted!,
    line: light.line!,
    vermillionInk: light["vermillion-ink"]!,
    ground: dark.paper!,
  }
}

/** The brand marks from public/brand, as images the cards can draw: full colour, and reversed for the sheet. */
const svg = (data: Buffer) => `data:image/svg+xml;base64,${data.toString("base64")}`
const markColour = async () => svg(await readFile(join(process.cwd(), "public/brand/psa-mark.svg")))
const markReversed = async () =>
  svg(await readFile(join(process.cwd(), "public/brand/psa-mark-reversed.svg")))

const mono = {
  fontFamily: "IBM Plex Mono",
  fontWeight: 400,
  letterSpacing: 1,
  textTransform: "uppercase",
  whiteSpace: "nowrap",
} as const

/** The demo stamp, until the atlas holds real data (COPY §10). */
const Stamp = ({ colour }: { colour: string }) => (
  <div
    style={{
      ...mono,
      display: "flex",
      flexShrink: 0,
      fontSize: 18,
      color: colour,
      border: `2px solid ${colour}`,
      padding: "3px 9px",
    }}
  >
    {t.demoStamp}
  </div>
)

/** The ground: dark, with crop marks at the card's corners; the card is 600×514, centred. */
function Frame({
  colours,
  card,
  children,
}: {
  colours: Palette
  card: string
  children: ReactNode
}) {
  const tick = (style: Record<string, number | string>) => (
    <div style={{ position: "absolute", background: colours.paper, ...style }} />
  )
  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: colours.ground,
        position: "relative",
      }}
    >
      {[30, 572].map((y) => (
        <div key={`h${y}`} style={{ display: "flex" }}>
          {tick({ left: 268, top: y + 27, width: 20, height: 2 })}
          {tick({ left: 912, top: y + 27, width: 20, height: 2 })}
        </div>
      ))}
      {[300, 898].map((x) => (
        <div key={`v${x}`} style={{ display: "flex" }}>
          {tick({ left: x, top: 26, width: 2, height: 20 })}
          {tick({ left: x, top: 584, width: 2, height: 20 })}
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: 300,
          top: 58,
          width: 600,
          height: 514,
          display: "flex",
          flexDirection: "column",
          padding: "38px 42px",
          background: card,
        }}
      >
        {children}
      </div>
    </div>
  )
}

/** The home preview: the vermillion sheet with the mark, the maker credit, the scope and the promise. */
export async function homeCard() {
  const [colours, sheet] = await Promise.all([palette(), markReversed()])
  return (
    <Frame colours={colours} card={colours.vermillionInk}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws this <img>, not a browser */}
        <img src={sheet} width={68} height={68} alt="" />
        <div
          style={{
            fontFamily: "Space Grotesk",
            fontWeight: 500,
            fontSize: 44,
            color: colours.paper,
          }}
        >
          {messages.brand.name}
        </div>
      </div>
      <div
        style={{ fontFamily: "IBM Plex Sans", fontSize: 18, color: colours.paper, marginTop: 14 }}
      >
        {t.maker}
      </div>
      <div style={{ ...mono, fontSize: 20, color: colours.paper, marginTop: 34 }}>
        {t.homeScope}
      </div>
      <div
        style={{
          fontFamily: "Space Grotesk",
          fontWeight: 700,
          fontSize: 56,
          lineHeight: 1.08,
          color: colours.paper,
          marginTop: 22,
        }}
      >
        {t.homePromise}
      </div>
      {isDemoMode(process.env.DEMO_MODE) ? (
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "auto" }}>
          <Stamp colour={colours.paper} />
        </div>
      ) : null}
    </Frame>
  )
}

/**
 * What a shop's preview says, every word from its published record: the place, the name, and up to three capabilities
 * whose provision is known (in-house or outsourced), each with its evidence wording (COPY §6). Exported for the test
 * that compares it with the database.
 */
export function shopCardText(shop: ShopProfile) {
  return {
    place: shop.place,
    name: shop.name,
    demo: shop.isDemo,
    capabilities: shop.capabilities
      .filter((c) => c.provision !== "unknown")
      .slice(0, 3)
      .map((c) => ({
        label: c.label,
        provision: provisionLabel(c.provision),
        evidence: evidenceLabel(c),
      })),
  }
}

/** A shop's preview: its place, name and capabilities on the paper card, the mark and the maker credit below. */
export async function shopCard(shop: ShopProfile) {
  const [colours, sheet] = await Promise.all([palette(), markColour()])
  const text = shopCardText(shop)
  return (
    <Frame colours={colours} card={colours.panel}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
        <div style={{ ...mono, fontSize: 18, color: colours.muted }}>
          {text.demo ? `${text.place} · ${t.demoData}` : text.place}
        </div>
        {text.demo ? <Stamp colour={colours.ink} /> : null}
      </div>
      <div
        style={{
          fontFamily: "Space Grotesk",
          fontWeight: 700,
          fontSize: 52,
          lineHeight: 1,
          color: colours.ink,
          marginTop: 12,
          paddingBottom: 16,
          flexShrink: 0,
          borderBottom: `2px solid ${colours.ink}`,
        }}
      >
        {text.name}
      </div>
      {text.capabilities.map((c) => (
        <div
          key={c.label}
          style={{
            display: "flex",
            flexDirection: "column",
            padding: "10px 0 8px 24px",
            borderBottom: `1px solid ${colours.line}`,
            position: "relative",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 20,
              width: 12,
              height: 12,
              borderRadius: 6,
              background: colours.ink,
            }}
          />
          <div style={{ display: "flex", gap: 10, fontFamily: "IBM Plex Sans", fontSize: 22 }}>
            <span style={{ fontWeight: 600, color: colours.ink }}>{c.label}</span>
            <span style={{ fontWeight: 400, color: colours.muted }}>{c.provision}</span>
          </div>
          <div style={{ ...mono, fontSize: 16, color: colours.muted, marginTop: 4 }}>
            {c.evidence}
          </div>
        </div>
      ))}
      <div style={{ display: "flex", alignItems: "flex-end", gap: 14, marginTop: "auto" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws this <img>, not a browser */}
        <img src={sheet} width={52} height={52} alt="" />
        <div
          style={{ fontFamily: "Space Grotesk", fontWeight: 500, fontSize: 32, color: colours.ink }}
        >
          {messages.brand.name}
        </div>
        <div
          style={{ fontFamily: "IBM Plex Sans", fontSize: 14, color: colours.ink, marginLeft: 12 }}
        >
          {t.maker}
        </div>
      </div>
    </Frame>
  )
}
