import { readFile } from "node:fs/promises"
import { join } from "node:path"
import type { ReactNode } from "react"

import type { Capability } from "@/lib/capabilities"
import { isDemoMode } from "@/lib/demo-mode"
import { format, messages } from "@/lib/messages"
import { evidenceLabel, provisionLabel } from "@/lib/shops/capability-labels"
import type { ShopProfile } from "@/lib/shops/profile"

// Link-preview images (ticket 29, ADR-0009): 1200×630 PNGs drawn by Next.js ImageResponse (Satori) as in the approved
// designs (D-025, docs/brand/screenshots/social/og-{home,shop}-1200x630.png). Satori takes inline styles and flexbox
// only, so the cards are written here rather than reused from the page. Colours come from app/tokens.css and the marks
// from public/brand: no colour of its own. Public data only: no contact data, no point. Whatever a record holds, the
// card keeps its shape: the name takes at most two lines, long words break, labels end in an ellipsis, and the mark and
// the maker credit are pinned to the bottom, so they are never cut.

export const OG_SIZE = { width: 1200, height: 630 }
/** The card on the ground: 600×514, centred, with 42px of padding at the sides (the approved designs). */
const CARD = { left: 300, top: 58, width: 600, height: 514, pad: 42 }
const INNER = CARD.width - 2 * CARD.pad
const t = messages.og

type Font = { name: string; data: Buffer; weight: 400 | 500 | 600 | 700; style: "normal" }
export type Palette = Record<
  | "paper"
  | "panel"
  | "ink"
  | "muted"
  | "line"
  | "vermillion"
  | "vermillionInk"
  | "ground"
  | "mutedOnInk",
  string
>

const face = async (
  name: string,
  data: Promise<Buffer>,
  weight: Font["weight"],
): Promise<Font> => ({
  name,
  data: await data,
  weight,
  style: "normal",
})
const svg = (data: Buffer) => `data:image/svg+xml;base64,${data.toString("base64")}`

/** The brand's colours: the light theme's, and the dark theme's paper as the ground. A missing token is an error. */
function palette(css: string): Palette {
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`)
    if (start < 0) throw new Error(`app/tokens.css has no "${selector}" block`)
    const body = css.slice(start, css.indexOf("}", start))
    return new Map([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]))
  }
  const light = block(":root")
  const dark = block(':root[data-theme="dark"]')
  const token = (from: Map<string, string>, name: string) => {
    const value = from.get(name)
    if (!value) throw new Error(`app/tokens.css has no --${name}`)
    return value
  }
  return {
    paper: token(light, "paper"),
    panel: token(light, "panel"),
    ink: token(light, "ink"),
    muted: token(light, "muted"),
    line: token(light, "line"),
    vermillion: token(light, "vermillion"),
    vermillionInk: token(light, "vermillion-ink"),
    ground: token(dark, "paper"),
    mutedOnInk: token(dark, "muted"), // the approved grey for small text on the ink card
  }
}

// Read once per server process: the faces, the colours and the marks do not change while it runs. Each path is written
// out, so the build ships exactly these files with the image routes.
let inputs:
  | Promise<{ fonts: Font[]; colours: Palette; marks: { colour: string; reversed: string } }>
  | undefined
/** The faces, the brand's colours and the marks, shared with the social templates (ticket 43). */
export const load = () =>
  (inputs ??= (async () => {
    const cwd = process.cwd()
    const [fonts, css, colour, reversed] = await Promise.all([
      Promise.all([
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
        // The letters beyond Latin-1 (geo ticket 07). Under a name of their own, as Satori takes one face per name and
        // weight: it falls back to them, then to Plex Sans, which also holds Greek and Cyrillic.
        face(
          "Space Grotesk Ext",
          readFile(join(cwd, "app/fonts/space-grotesk-latin-ext-500-normal.woff")),
          500,
        ),
        face(
          "Space Grotesk Ext",
          readFile(join(cwd, "app/fonts/space-grotesk-latin-ext-700-normal.woff")),
          700,
        ),
        face("IBM Plex Sans", readFile(join(cwd, "app/fonts/IBMPlexSans-Regular.woff")), 400),
        face("IBM Plex Sans", readFile(join(cwd, "app/fonts/IBMPlexSans-SemiBold.woff")), 600),
        face("IBM Plex Mono", readFile(join(cwd, "app/fonts/IBMPlexMono-Regular.woff")), 400),
      ]),
      readFile(join(cwd, "app/tokens.css")),
      readFile(join(cwd, "public/brand/psa-mark.svg")),
      readFile(join(cwd, "public/brand/psa-mark-reversed.svg")),
    ])
    return {
      fonts,
      colours: palette(css.toString()),
      marks: { colour: svg(colour), reversed: svg(reversed) },
    }
  })())

/** The faces the cards use (ADR-0009: WOFF, as Satori reads no WOFF2). */
export const ogFonts = async () => (await load()).fonts

export const mono = {
  fontFamily: "IBM Plex Mono",
  fontWeight: 400,
  letterSpacing: 1,
  textTransform: "uppercase",
  whiteSpace: "nowrap",
} as const
/** One line that ends in an ellipsis when it is too long for its box. */
export const oneLine = {
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
} as const

/**
 * Room below a title's two clipped lines for the second line's descenders (g, y, ρ), which a line height of 1 puts
 * outside the box; the negative margin keeps everything below where it was.
 */
const titleBox = (size: number) => {
  const descent = Math.ceil(0.2 * size)
  return { maxHeight: 2 * size + descent, paddingBottom: descent, marginBottom: -descent }
}

/** The demo stamp, until the atlas holds real data (COPY §10). */
export const Stamp = ({ colour, fontSize = 18 }: { colour: string; fontSize?: number }) => (
  <div
    style={{
      ...mono,
      display: "flex",
      flexShrink: 0,
      fontSize,
      color: colour,
      border: `2px solid ${colour}`,
      padding: "3px 9px",
    }}
  >
    {t.demoStamp}
  </div>
)

/** A shop's public position on a plate: approximate for a city-level listing (the dashed marker). */
export type PlateMarker = { lng: number; lat: number; approximate: boolean }

/**
 * Positions on a plate of this size: the shops' public points, framed with a margin (`fill` of the plate; above 1 the
 * outer ones fall beyond the middle, as on a map seen through a card); one place keeps a span.
 */
export function project(
  markers: PlateMarker[],
  width: number,
  height: number,
  fill = 0.76,
  byWidth = false,
) {
  if (!markers.length) return []
  const lat0 = markers.reduce((sum, m) => sum + m.lat, 0) / markers.length
  const k = Math.cos((lat0 * Math.PI) / 180)
  const xs = markers.map((m) => m.lng * k)
  const ys = markers.map((m) => m.lat)
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ]
  const span = 0.03 // about 3 km: a single shop, or shops at one point, still sit on a city-sized plate
  // By width only (a link preview's wide plate): the shops spread across it, the card covers the middle, and the
  // outer ones show beside it; any beyond the top or bottom are cut, as a map's edge cuts them.
  const scale = byWidth
    ? (width * fill) / Math.max(maxX - minX, span)
    : Math.min(
        (width * fill) / Math.max(maxX - minX, span),
        (height * fill) / Math.max(maxY - minY, span),
      )
  return markers.map((m, i) => ({
    x: width / 2 + (xs[i]! - (minX + maxX) / 2) * scale,
    y: height / 2 - (ys[i]! - (minY + maxY) / 2) * scale,
    approximate: m.approximate,
  }))
}

/**
 * A shop on the plate, in the map's marker language (DESIGN-TOKENS S1, COMPONENT-STATES): an exact listing is the ink
 * label marker, a 28×22 tile with a 4px radius and a 6px downward notch whose tip is the point; a city-level listing is a dashed
 * tile with a ring and no notch, so it never reads as a located point (FR-014). Public positions only.
 */
function PlatePin({
  x,
  y,
  approximate,
  colours,
}: {
  x: number
  y: number
  approximate: boolean
  colours: Palette
}) {
  const [w, h, notch, half] = [28, 22, 6, 5] // S1: 28×22, 4px radius, a 6px notch 10px wide
  return approximate ? (
    <div
      style={{
        position: "absolute",
        left: x - w / 2,
        top: y - h / 2,
        width: w,
        height: h,
        borderRadius: 4,
        border: `2px dashed ${colours.ink}`,
        background: colours.paper,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div style={{ width: 10, height: 10, borderRadius: 5, border: `2px solid ${colours.ink}` }} />
    </div>
  ) : (
    // The notch's tip sits on the point; the tile stands above it. An SVG, as Satori draws no border triangles.
    <svg
      style={{ position: "absolute", left: x - w / 2, top: y - h - notch }}
      width={w}
      height={h + notch}
      viewBox={`0 0 ${w} ${h + notch}`}
    >
      <rect x={0} y={0} width={w} height={h} rx={4} fill={colours.ink} />
      <path
        d={`M${w / 2 - half} ${h} L${w / 2} ${h + notch} L${w / 2 + half} ${h} Z`}
        fill={colours.ink}
      />
      <circle cx={w / 2} cy={h / 2} r={4} fill={colours.paper} />
    </svg>
  )
}

/**
 * The ground: dark, with crop marks at the card's corners; or, with `plate`, the stylised map plate of the social
 * templates (paper, a grid and the shops' public positions) as the approved city design's map, until map data and tiles
 * are decided (ticket 22).
 */
function Frame({
  colours,
  card,
  plate,
  children,
}: {
  colours: Palette
  card: string
  plate?: PlateMarker[]
  children: ReactNode
}) {
  const right = CARD.left + CARD.width
  const bottom = CARD.top + CARD.height
  const mark = plate ? colours.ink : colours.paper
  const tick = (key: string, left: number, top: number, width: number, height: number) => (
    <div key={key} style={{ position: "absolute", left, top, width, height, background: mark }} />
  )
  const { width, height } = OG_SIZE
  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        background: plate ? colours.paper : colours.ground,
        position: "relative",
      }}
    >
      {plate
        ? [
            ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
              <div
                key={`v${i}`}
                style={{
                  position: "absolute",
                  left: (width * i) / 10,
                  top: 0,
                  width: 1,
                  height,
                  background: colours.line,
                }}
              />
            )),
            ...[1, 2, 3, 4].map((i) => (
              <div
                key={`h${i}`}
                style={{
                  position: "absolute",
                  top: (height * i) / 5,
                  left: 0,
                  height: 1,
                  width,
                  background: colours.line,
                }}
              />
            )),
            ...project(plate, width, height, 0.94, true).map((m, i) => (
              <PlatePin
                key={`m${i}`}
                x={m.x}
                y={m.y}
                approximate={m.approximate}
                colours={colours}
              />
            )),
          ]
        : null}
      {tick("tl-h", CARD.left - 32, CARD.top - 1, 20, 2)}
      {tick("tl-v", CARD.left, CARD.top - 32, 2, 20)}
      {tick("tr-h", right + 12, CARD.top - 1, 20, 2)}
      {tick("tr-v", right - 2, CARD.top - 32, 2, 20)}
      {tick("bl-h", CARD.left - 32, bottom - 1, 20, 2)}
      {tick("bl-v", CARD.left, bottom + 12, 2, 20)}
      {tick("br-h", right + 12, bottom - 1, 20, 2)}
      {tick("br-v", right - 2, bottom + 12, 2, 20)}
      <div
        style={{
          position: "absolute",
          left: CARD.left,
          top: CARD.top,
          width: CARD.width,
          height: CARD.height,
          display: "flex",
          flexDirection: "column",
          padding: `38px ${CARD.pad}px`,
          background: card,
          overflow: "hidden",
        }}
      >
        {children}
      </div>
    </div>
  )
}

/**
 * Pinned to the card's bottom, never cut: the mark, the wordmark (Space Grotesk 700, the approved social design) and,
 * under it as on the social templates, the maker credit at the largest size the hierarchy allows (cap height 39%: 14px
 * under 36px, BRAND-DECISION §6). Owner 2026-11-18: the credit was about 3px in a square thumbnail at 12px inline;
 * this is the readable size that still leaves the title the largest text (docs/review/evidence/42-og/qa).
 */
const Signature = ({ mark, colour, credit }: { mark: string; colour: string; credit: string }) => (
  <div
    style={{
      position: "absolute",
      left: CARD.pad,
      bottom: 38,
      display: "flex",
      alignItems: "center",
      gap: 14,
    }}
  >
    {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws this <img>, not a browser */}
    <img src={mark} width={52} height={52} alt="" />
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div
        style={{
          fontFamily: "Space Grotesk",
          fontWeight: 700,
          fontSize: 36,
          lineHeight: 1,
          color: colour,
        }}
      >
        {messages.brand.name}
      </div>
      <div style={{ fontFamily: "IBM Plex Sans", fontSize: 14, color: credit, marginTop: 5 }}>
        {t.maker}
      </div>
    </div>
  </div>
)

/** The home preview: the vermillion sheet with the mark, the maker credit, the scope and the promise. */
export async function homeCard() {
  const { colours, marks } = await load()
  return (
    <Frame colours={colours} card={colours.vermillionInk}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws this <img>, not a browser */}
        <img src={marks.reversed} width={68} height={68} alt="" />
        <div
          style={{
            fontFamily: "Space Grotesk",
            fontWeight: 700,
            fontSize: 44,
            color: colours.paper,
          }}
        >
          {messages.brand.name}
        </div>
      </div>
      {/* The credit's cap height at most 40% of the wordmark's (BRAND-DECISION §6): 17px under 44px. */}
      <div
        style={{ fontFamily: "IBM Plex Sans", fontSize: 17, color: colours.paper, marginTop: 14 }}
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
 * whose provision is known (in-house or outsourced, not "Not confirmed"), each with its evidence wording (COPY §6).
 * Exported for the test that compares it with the database.
 */
/**
 * A shop's name as previews and link titles show it: a demo fixture says so where the title is all a thumbnail shows
 * (owner 2026-11-19, N-7); the seed's fixtures are named "Demo …" already, so only another demo name gets the prefix.
 */
export const demoShopName = (shop: Pick<ShopProfile, "name" | "isDemo">) =>
  shop.isDemo && !/^demo\b/i.test(shop.name)
    ? format(messages.og.demoName, { name: shop.name })
    : shop.name

export function shopCardText(shop: ShopProfile) {
  return {
    place: shop.place,
    // A demo fixture's name says so where the title is all a thumbnail shows (N-7); the seed's names already start so.
    name: demoShopName(shop),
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

/**
 * The name's size by its length, and how many lines it takes at that size (at most two, the rest hidden): Space
 * Grotesk 700 sets about 0.5em a character, so a line holds `INNER / (0.5 × size)` of them.
 */
export function nameFit(name: string) {
  const size = name.length <= 19 ? 52 : name.length <= 32 ? 44 : 38
  const perLine = Math.floor(INNER / (0.5 * size))
  return { size, lines: Math.min(2, Math.ceil(name.length / perLine)) }
}

/** A shop's preview: its place, name and capabilities on the paper card, the mark and the maker credit below. */
export async function shopCard(shop: ShopProfile) {
  const { colours, marks } = await load()
  const text = shopCardText(shop)
  const name = nameFit(text.name)
  // Three capabilities under a one-line name, two under a two-line one: the signature below stays clear.
  const capabilities = text.capabilities.slice(0, name.lines > 1 ? 2 : 3)
  return (
    <Frame colours={colours} card={colours.panel}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexShrink: 0,
        }}
      >
        <div style={{ ...mono, ...oneLine, fontSize: 18, color: colours.muted }}>{text.place}</div>
        {text.demo ? <Stamp colour={colours.ink} /> : null}
      </div>
      <div
        style={{
          fontFamily: "Space Grotesk",
          fontWeight: 700,
          fontSize: name.size,
          lineHeight: 1,
          ...titleBox(name.size),
          // As on the list card: a name longer than two lines ends in an ellipsis.
          display: "block",
          lineClamp: 2,
          overflow: "hidden",
          wordBreak: "break-word",
          color: colours.ink,
          marginTop: 12,
          flexShrink: 0,
        }}
      >
        {text.name}
      </div>
      <div style={{ height: 2, background: colours.ink, marginTop: 16, flexShrink: 0 }} />
      {capabilities.map((c) => (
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
            <span style={{ ...oneLine, fontWeight: 600, color: colours.ink }}>{c.label}</span>
            <span style={{ flexShrink: 0, fontWeight: 400, color: colours.muted }}>
              {c.provision}
            </span>
          </div>
          <div style={{ ...mono, ...oneLine, fontSize: 16, color: colours.muted, marginTop: 4 }}>
            {c.evidence}
          </div>
        </div>
      ))}
      <Signature mark={marks.colour} colour={colours.ink} credit={colours.muted} />
    </Frame>
  )
}

/**
 * What a city or capability page's preview says (ticket 42): the page's own eyebrow, title and count line, and the demo
 * stamp when demo mode is on or a counted listing is a demo one.
 */
export type ListCardText = {
  eyebrow: string
  /** The place's reference point, written as the approved design does; kept whole when the eyebrow is too long. */
  point?: string
  title: string
  count: string
  demo: boolean
  /** The shops' public positions, for the plate behind the card. */
  markers?: PlateMarker[]
}

/** The figure's size: IBM Plex Sans SemiBold, two lines at most. */
const FIGURE = 26
/**
 * Whether the figure fits its two lines, wrapped at words. Plex Sans SemiBold sets about 0.47em a character (measured:
 * 38 characters take 468px at 26px; docs/review/evidence/42-og/qa); 0.5em leaves a margin for wide letters.
 */
function fitsTwoLines(text: string, perLine = Math.floor(INNER / (0.5 * FIGURE))) {
  let lines = 1
  let used = 0
  for (const word of text.split(" ")) {
    const need = used ? used + 1 + word.length : word.length
    if (need <= perLine) used = need
    else [lines, used] = [lines + 1, word.length]
  }
  return lines <= 2
}

/** A place's reference point as the approved city design writes it: "51.05° N 3.72° E". */
export const coordinates = ({ lat, lng }: { lat: number; lng: number }) =>
  `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? "S" : "N"} ${Math.abs(lng).toFixed(2)}° ${lng < 0 ? "W" : "E"}`

/** A city page's preview text; `total` is its list's (placeShops), so the image and the page say the same number. */
export function placeCardText(
  place: string,
  total: number,
  demo = false,
  extra: {
    point?: { lat: number; lng: number } | null
    inHouse?: number | null
    markers?: PlateMarker[]
  } = {},
): ListCardText {
  const m = messages.places
  const isDemo = demo || isDemoMode(process.env.DEMO_MODE)
  // The approved design's figure ("10 demo shops listed"): demo data says so in the figure itself, which a cropped or
  // small preview still shows (owner 2026-11-18); the page's own count line keeps its longer form.
  const count = format(
    isDemo
      ? total === 1
        ? m.ogDemoCountOne
        : m.ogDemoCountMany
      : total === 1
        ? m.ogCountOne
        : m.ogCountMany,
    { n: total },
  )
  // None recorded is not the same as none: a 0 leaves the figure out, as an inactive term does.
  const inHouse = extra.inHouse
    ? format(extra.inHouse === 1 ? m.ogInHouseOne : m.ogInHouseMany, { n: extra.inHouse })
    : null
  return {
    // The approved design's eyebrow: the place and the gazetteer's reference point (public); no plate number.
    eyebrow: extra.point ? place : m.eyebrow,
    point: extra.point ? coordinates(extra.point) : undefined,
    // At a feed's thumbnail size only the title is legible, so demo data says so there too (owner 2026-11-19, N-7).
    title: format(isDemo ? m.ogDemoTitle : m.title, { place }),
    // The second figure of the approved design (placeInHouseCount): shops that report offset or digital printing
    // in-house, declared by the shop or checked by an editor, never upgraded. Left out when the two would not fit the
    // figure's two lines whole.
    count: inHouse && fitsTwoLines(`${count} · ${inHouse}`) ? `${count} · ${inHouse}` : count,
    demo: isDemo,
    markers: extra.markers,
  }
}

/** A capability page's preview text; `total` is its list's (capabilityShops). */
export function capabilityCardText(
  term: Capability,
  total: number,
  demo = false,
  markers?: PlateMarker[],
): ListCardText {
  const m = messages.capabilities
  const isDemo = demo || isDemoMode(process.env.DEMO_MODE)
  const many = isDemo ? m.ogDemoCountMany : m.countMany
  const one = isDemo ? m.ogDemoCountOne : m.countOne
  return {
    eyebrow: term.kind === "process" ? m.process : m.finishing,
    title: format(isDemo ? m.ogDemoTitle : m.title, { capability: term.label }),
    count: total ? format(total === 1 ? one : many, { n: total }) : m.none,
    demo: isDemo,
    markers,
  }
}

/**
 * A city or capability page's preview: the ink card of the approved city design (og-city), on the same ground as the
 * others. The title takes the largest size at which it fits two lines (titleFit); two lines are all it ever shows.
 */
export function titleFit(title: string) {
  // Space Grotesk 700 sets about 0.55em a character; words wrap, so this errs towards the smaller size.
  const sizes = [74, 60, 48, 40]
  return (
    sizes.find((size) => Math.ceil(title.length / Math.floor(INNER / (0.55 * size))) <= 2) ?? 40
  )
}

export async function listCard(text: ListCardText) {
  const { colours, marks } = await load()
  const size = titleFit(text.title)
  return (
    <Frame colours={colours} card={colours.ink} plate={text.markers ?? []}>
      {/* A long place name gives way (an ellipsis); the reference point stays whole. */}
      <div
        style={{ display: "flex", width: INNER, flexShrink: 0, fontSize: 18, color: colours.paper }}
      >
        <div style={{ ...mono, ...oneLine, flexShrink: 1, minWidth: 0 }}>{text.eyebrow}</div>
        {text.point ? (
          // A no-break space: Satori drops a box's leading space.
          <div style={{ ...mono, flexShrink: 0 }}>{`\u00a0· ${text.point}`}</div>
        ) : null}
      </div>
      <div
        style={{
          fontFamily: "Space Grotesk",
          fontWeight: 700,
          fontSize: size,
          lineHeight: 1,
          letterSpacing: -1,
          ...titleBox(size), // two lines (lineClamp), never part of a third
          // A name too long for two lines even at the smallest size ends in an ellipsis (cut at a character) rather than
          // a hidden third line; no Belgian municipality's name is that long.
          display: "block",
          lineClamp: 2,
          overflow: "hidden",
          wordBreak: "break-word",
          color: colours.paper,
          marginTop: 16,
          flexShrink: 0,
        }}
      >
        {text.title}
      </div>
      <div
        style={{
          fontFamily: "IBM Plex Sans",
          fontWeight: 600,
          fontSize: FIGURE,
          lineHeight: 1.3,
          maxHeight: 68,
          overflow: "hidden",
          color: colours.paper,
          marginTop: 22,
          flexShrink: 0,
        }}
      >
        {text.count}
      </div>
      {text.demo ? (
        <div style={{ display: "flex", flexDirection: "column", marginTop: 8 }}>
          <div style={{ ...mono, fontSize: 16, color: colours.paper }}>{t.demoCounts}</div>
          <div style={{ display: "flex", marginTop: 12 }}>
            <Stamp colour={colours.paper} />
          </div>
        </div>
      ) : null}
      <Signature mark={marks.reversed} colour={colours.paper} credit={colours.mutedOnInk} />
    </Frame>
  )
}
