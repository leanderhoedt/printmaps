import type { CSSProperties, ReactNode } from "react"

import { format, messages } from "@/lib/messages"
import { load, mono, oneLine, shopCardText, Stamp, type Palette } from "@/lib/og/image"
import { formatDate } from "@/lib/shops/capability-labels"
import type { ShopProfile } from "@/lib/shops/profile"

import type { FinishingFinder, Marker, PrintMap } from "./data"

// Ticket 43 (FR-040, FR-041; COPY §10; the approved D-025 social designs, docs/brand/screenshots/social): the editor's
// Instagram and link templates, drawn by ImageResponse (Satori: inline styles, flexbox) like the link previews (ADR-0009).
// Colours, faces and marks come from lib/og. Until the owner decides on map data and tiles (ticket 22), the designs'
// OpenStreetMap plate is a stylised one: a paper sheet with a grid and the shops' public positions, nothing else. A
// story keeps 250px clear at the top and bottom (Instagram's safe area).

export const SIZES = {
  post: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
  link: { width: 1200, height: 630 },
} as const
export type Size = keyof typeof SIZES
export type Template = "printMap" | "finishing" | "spotlight"
/** The sizes each template comes in. */
export const TEMPLATE_SIZES: Record<Template, readonly Size[]> = {
  printMap: ["post", "story", "link"],
  finishing: ["post"],
  spotlight: ["post"],
}

const s = messages.social
const flex = { display: "flex" } as const
const column = { display: "flex", flexDirection: "column" } as const
const display = (fontSize: number, fontWeight = 700): CSSProperties => ({
  fontFamily: "Space Grotesk",
  fontWeight,
  fontSize,
  lineHeight: 1,
})
const sans = (fontSize: number, fontWeight = 400): CSSProperties => ({
  fontFamily: "IBM Plex Sans",
  fontWeight,
  fontSize,
})
const issue = (n: number) => String(n).padStart(2, "0")
/** A big word's size by its length, so it fits the sheet's width (Space Grotesk 700 sets about 0.55em a letter). */
const fit = (text: string, width: number, max: number) =>
  Math.max(56, Math.min(max, Math.floor(width / (0.58 * Math.max(text.length, 1)))))

/** Positions on a plate of this size: the shops' public points, framed with a margin; one place keeps a span. */
export function project(markers: Marker[], width: number, height: number) {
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
  const scale = Math.min(
    (width * 0.76) / Math.max(maxX - minX, span),
    (height * 0.76) / Math.max(maxY - minY, span),
  )
  return markers.map((m, i) => ({
    x: width / 2 + (xs[i]! - (minX + maxX) / 2) * scale,
    y: height / 2 - (ys[i]! - (minY + maxY) / 2) * scale,
    approximate: m.approximate,
  }))
}

function Plate({
  markers,
  width,
  height,
  colours,
  caption,
  on,
}: {
  markers: Marker[]
  width: number
  height: number
  colours: Palette
  caption?: string
  on: string
}) {
  const cell = 44
  return (
    <div style={{ ...column, width, flexShrink: 0 }}>
      <div
        style={{
          ...flex,
          position: "relative",
          width,
          height,
          background: colours.paper,
          border: `2px solid ${on}`,
          overflow: "hidden",
        }}
      >
        {[1, 2, 3, 4].map((i) => (
          <div
            key={`v${i}`}
            style={{
              position: "absolute",
              left: (width * i) / 5,
              top: 0,
              width: 1,
              height,
              background: colours.line,
            }}
          />
        ))}
        {[1, 2, 3].map((i) => (
          <div
            key={`h${i}`}
            style={{
              position: "absolute",
              top: (height * i) / 4,
              left: 0,
              height: 1,
              width,
              background: colours.line,
            }}
          />
        ))}
        {["A", "B", "C", "D", "E"].map((letter, i) => (
          <div
            key={letter}
            style={{
              ...mono,
              position: "absolute",
              left: (width * i) / 5 + 10,
              top: 8,
              fontSize: 16,
              color: colours.muted,
            }}
          >
            {letter}
          </div>
        ))}
        {project(markers, width, height).map((m, i) =>
          m.approximate ? (
            <div
              key={i}
              style={{
                ...flex,
                position: "absolute",
                left: m.x - cell / 2,
                top: m.y - cell / 2,
                width: cell,
                height: cell,
                alignItems: "center",
                justifyContent: "center",
                background: colours.paper,
                border: `3px dashed ${colours.ink}`,
                borderRadius: 6,
              }}
            >
              <div
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  border: `3px solid ${colours.ink}`,
                }}
              />
            </div>
          ) : (
            <div
              key={i}
              style={{
                ...flex,
                position: "absolute",
                left: m.x - cell / 2,
                top: m.y - cell / 2,
                width: cell,
                height: cell,
                alignItems: "center",
                justifyContent: "center",
                background: colours.ink,
                borderRadius: 6,
              }}
            >
              <div style={{ width: 12, height: 12, borderRadius: 6, background: colours.paper }} />
            </div>
          ),
        )}
      </div>
      {caption ? (
        <div style={{ ...mono, ...oneLine, fontSize: 20, color: on, marginTop: 14 }}>{caption}</div>
      ) : null}
    </div>
  )
}

/** The head: the series line and, with demo data, the stamp. */
const Head = ({
  series,
  demo,
  on,
  fontSize = 28,
}: {
  series: string
  demo: boolean
  on: string
  fontSize?: number
}) => (
  <div style={{ ...flex, justifyContent: "space-between", alignItems: "center", gap: 24 }}>
    <div style={{ ...mono, ...oneLine, fontSize, color: on }}>{series}</div>
    {demo ? <Stamp colour={on} /> : null}
  </div>
)

/** The foot: the mark, the wordmark and the maker credit (cap height ≤ 40%), and where the counts come from. */
function Signature({
  mark,
  on,
  muted,
  demo,
  scale = 1,
}: {
  mark: string
  on: string
  muted: string
  demo: boolean
  scale?: number
}) {
  const date = formatDate(new Date().toISOString().slice(0, 10)).replaceAll(" ", "\u00a0") // one line
  return (
    <div
      style={{
        ...flex,
        justifyContent: "space-between",
        alignItems: "flex-end",
        marginTop: "auto",
        gap: 24,
      }}
    >
      <div style={column}>
        <div style={{ ...flex, alignItems: "center", gap: 18 * scale }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws this <img>, not a browser */}
          <img src={mark} width={64 * scale} height={64 * scale} alt="" />
          <div style={{ ...display(54 * scale, 500), color: on }}>{messages.brand.name}</div>
        </div>
        <div style={{ ...sans(21 * scale), color: muted, marginTop: 10 * scale }}>
          {messages.og.maker}
        </div>
      </div>
      <div
        style={{
          ...mono,
          fontSize: 20 * scale,
          color: muted,
          textAlign: "right",
          whiteSpace: "normal",
          maxWidth: 420 * scale,
        }}
      >
        {format(demo ? s.demoCounts : s.counts, { date })}
      </div>
    </div>
  )
}

const Sheet = ({ size, ground, children }: { size: Size; ground: string; children: ReactNode }) => (
  <div
    style={{
      ...column,
      width: "100%",
      height: "100%",
      background: ground,
      padding: size === "story" ? "250px 72px" : size === "link" ? "44px 56px" : "64px 64px 56px",
    }}
  >
    {children}
  </div>
)

/** The Print Map, as a post, a story (or Reel cover) or a link card (COPY §10). */
export async function printMapCard(
  data: PrintMap,
  size: Size,
  number: number,
  headline: string | null,
) {
  const { colours, marks } = await load()
  const series = format(s.printMapSeries, { n: issue(number) })
  const caption = format(s.plate, { n: issue(number), place: data.place })
  const counted = `${data.shops} ${data.demo ? s.demoShopsMapped : s.shopsMapped}`
  const inHouse = format(s.inHouse, { m: data.inHouse, process: data.process.toLowerCase() })
  const dashed = data.markers.some((m) => m.approximate)
  if (size === "post")
    return (
      <Sheet size={size} ground={colours.vermillionInk}>
        <Head series={series} demo={data.demo} on={colours.paper} />
        {headline ? (
          <div style={{ ...display(84), color: colours.paper, marginTop: 44 }}>{headline}</div>
        ) : (
          <div style={{ ...column, marginTop: 44 }}>
            <div style={{ ...display(76), color: colours.paper, lineHeight: 1.04 }}>
              {s.printMapAsk}
            </div>
            <div style={{ ...flex, marginTop: 8 }}>
              <span style={{ ...display(fit(`${data.place}?`, 940, 220)), color: colours.paper }}>
                {data.place}
              </span>
              <span style={{ ...display(fit(`${data.place}?`, 940, 220)), color: colours.ink }}>
                ?
              </span>
            </div>
          </div>
        )}
        <div style={{ ...flex, gap: 40, marginTop: 52 }}>
          <div style={{ ...column, width: 380 }}>
            <div style={{ ...display(150), color: colours.paper }}>{String(data.shops)}</div>
            <div style={{ ...display(42), color: colours.paper, marginTop: 12 }}>
              {data.demo ? s.demoShopsMapped : s.shopsMapped}
            </div>
            <div style={{ ...sans(30, 600), color: colours.paper, marginTop: 20 }}>{inHouse}</div>
            {dashed ? (
              <div
                style={{
                  ...mono,
                  fontSize: 18,
                  color: colours.paper,
                  marginTop: 28,
                  whiteSpace: "normal",
                }}
              >
                {s.dashed}
              </div>
            ) : null}
          </div>
          <Plate
            markers={data.markers}
            width={532}
            height={420}
            colours={colours}
            caption={caption}
            on={colours.paper}
          />
        </div>
        <Signature
          mark={marks.reversed}
          on={colours.paper}
          muted={colours.paper}
          demo={data.demo}
        />
      </Sheet>
    )
  if (size === "story")
    return (
      <Sheet size={size} ground={colours.ground}>
        <Head series={series} demo={data.demo} on={colours.paper} />
        <div
          style={{
            ...display(fit(`${data.place}:`, 936, 190)),
            color: colours.vermillion,
            marginTop: 36,
          }}
        >
          {headline ?? `${data.place}:`}
        </div>
        {headline ? null : (
          <div style={{ ...display(84), color: colours.paper, marginTop: 16 }}>
            {s.storyHeadline}
          </div>
        )}
        <div style={{ ...flex, justifyContent: "center", marginTop: 48 }}>
          <Plate
            markers={data.markers}
            width={860}
            height={660}
            colours={colours}
            caption={caption}
            on={colours.paper}
          />
        </div>
        <div
          style={{
            ...mono,
            fontSize: 24,
            color: colours.paper,
            marginTop: 28,
            whiteSpace: "normal",
          }}
        >
          {`${counted} · ${inHouse}`}
        </div>
        {dashed ? (
          <div
            style={{
              ...mono,
              fontSize: 20,
              color: colours.paper,
              marginTop: 10,
              whiteSpace: "normal",
            }}
          >
            {s.dashed}
          </div>
        ) : null}
        <div style={{ ...display(52, 500), color: colours.paper, marginTop: 36 }}>{s.cta}</div>
        <Signature
          mark={marks.reversed}
          on={colours.paper}
          muted={colours.paper}
          demo={data.demo}
        />
      </Sheet>
    )
  return (
    <Sheet size={size} ground={colours.ground}>
      <div style={{ ...flex, gap: 44, height: "100%" }}>
        <div style={{ ...column, flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
          <Head series={series} demo={data.demo} on={colours.paper} fontSize={20} />
          <div
            style={{
              ...display(fit(`${data.place}:`, 560, 104)),
              color: colours.vermillion,
              marginTop: 28,
            }}
          >
            {headline ?? `${data.place}:`}
          </div>
          {headline ? null : (
            <div style={{ ...display(48), color: colours.paper, marginTop: 10 }}>
              {s.storyHeadline}
            </div>
          )}
          <div
            style={{
              ...mono,
              fontSize: 18,
              color: colours.paper,
              marginTop: 22,
              whiteSpace: "normal",
            }}
          >
            {`${counted} · ${inHouse}`}
          </div>
          <Signature
            mark={marks.reversed}
            on={colours.paper}
            muted={colours.paper}
            demo={data.demo}
            scale={0.6}
          />
        </div>
        <Plate
          markers={data.markers}
          width={420}
          height={420}
          colours={colours}
          on={colours.paper}
        />
      </div>
    </Sheet>
  )
}

/** Finishing Finder (COPY §10): the finishing, its approved definition, and the shops that report it with labels. */
export async function finishingCard(
  data: FinishingFinder,
  number: number,
  headline: string | null,
  everywhere: string,
) {
  const { colours, marks } = await load()
  return (
    <Sheet size="post" ground={colours.ground}>
      <Head
        series={format(s.finishingSeries, { place: data.place ?? everywhere, n: issue(number) })}
        demo={data.demo}
        on={colours.paper}
      />
      <div style={{ ...display(64), color: colours.vermillion, marginTop: 40 }}>
        {headline ?? s.finishingTitle}
      </div>
      <div style={{ ...display(fit(data.label, 940, 200)), color: colours.paper, marginTop: 12 }}>
        {data.label}
      </div>
      <div style={{ ...flex, gap: 40, marginTop: 36, minHeight: 0 }}>
        {data.definition ? (
          <div
            style={{
              ...sans(30),
              color: colours.paper,
              lineHeight: 1.4,
              flexGrow: 1,
              maxHeight: 4 * 42,
              overflow: "hidden",
            }}
          >
            {data.definition}
          </div>
        ) : (
          <div style={{ flexGrow: 1 }} />
        )}
        {data.markers.length ? (
          <Plate
            markers={data.markers}
            width={260}
            height={220}
            colours={colours}
            on={colours.paper}
          />
        ) : null}
      </div>
      <div style={{ ...mono, fontSize: 24, color: colours.paper, marginTop: 36 }}>{s.reportIt}</div>
      <div style={{ height: 2, background: colours.paper, marginTop: 12 }} />
      {data.shops.map((shop) => (
        <div
          key={shop.position}
          style={{
            ...flex,
            gap: 28,
            padding: "18px 0",
            borderBottom: `1px solid ${colours.muted}`,
          }}
        >
          <div style={{ ...mono, fontSize: 24, color: colours.paper, width: 40 }}>
            {issue(shop.position)}
          </div>
          <div style={{ ...column, flexGrow: 1, minWidth: 0 }}>
            <div style={{ ...display(40), ...oneLine, color: colours.paper }}>{shop.name}</div>
            <div style={{ ...mono, ...oneLine, fontSize: 20, color: colours.paper, marginTop: 10 }}>
              {shop.evidence}
            </div>
          </div>
          <div style={{ ...sans(30, 600), color: colours.paper, flexShrink: 0 }}>
            {shop.provision}
          </div>
        </div>
      ))}
      <div style={{ ...sans(22), color: colours.paper, marginTop: 18 }}>{s.notGuarantee}</div>
      <Signature mark={marks.reversed} on={colours.paper} muted={colours.paper} demo={data.demo} />
    </Sheet>
  )
}

/** A shop spotlight: the shop's own published record, its capabilities only with their evidence labels (COPY §6). */
export async function spotlightCard(shop: ShopProfile, number: number, headline: string | null) {
  const { colours, marks } = await load()
  const text = shopCardText(shop)
  return (
    <Sheet size="post" ground={colours.paper}>
      <Head
        series={format(s.spotlightSeries, { n: issue(number) })}
        demo={text.demo}
        on={colours.ink}
      />
      {headline ? (
        <div style={{ ...display(64), color: colours.vermillionInk, marginTop: 44 }}>
          {headline}
        </div>
      ) : null}
      <div style={{ ...mono, fontSize: 26, color: colours.muted, marginTop: 44 }}>
        {[
          format(messages.profile.number, { n: String(shop.catalogueNumber).padStart(3, "0") }),
          text.place,
        ].join(" · ")}
      </div>
      <div
        style={{
          ...display(fit(text.name, 1900, 150)),
          color: colours.ink,
          marginTop: 18,
          lineHeight: 1.02,
          maxHeight: 2 * 1.02 * fit(text.name, 1900, 150),
          overflow: "hidden",
          wordBreak: "break-word",
        }}
      >
        {text.name}
      </div>
      <div style={{ height: 3, background: colours.ink, marginTop: 36 }} />
      {text.capabilities.map((c) => (
        <div
          key={c.label}
          style={{ ...column, padding: "22px 0", borderBottom: `1px solid ${colours.line}` }}
        >
          <div style={{ ...flex, justifyContent: "space-between", gap: 24 }}>
            <div style={{ ...display(46), ...oneLine, color: colours.ink }}>{c.label}</div>
            <div style={{ ...sans(32, 600), color: colours.ink, flexShrink: 0 }}>{c.provision}</div>
          </div>
          <div style={{ ...mono, ...oneLine, fontSize: 22, color: colours.muted, marginTop: 10 }}>
            {c.evidence}
          </div>
        </div>
      ))}
      <Signature mark={marks.colour} on={colours.ink} muted={colours.muted} demo={text.demo} />
    </Sheet>
  )
}
