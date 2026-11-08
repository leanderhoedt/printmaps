import type { CSSProperties, ReactNode } from "react"

import { isDemoMode } from "@/lib/demo-mode"
import { format, messages } from "@/lib/messages"
import { load, mono, oneLine, shopCardText, Stamp, type Palette } from "@/lib/og/image"
import { evidenceLabel, formatDate, provisionLabel } from "@/lib/shops/capability-labels"
import type { ShopProfile } from "@/lib/shops/profile"

import type { FinishingFinder, Marker, PrintMap } from "./data"

// Ticket 43 (FR-040, FR-041; COPY §10; the approved D-025 social designs, docs/brand/screenshots/social): the editor's
// Instagram and link templates, drawn by ImageResponse (Satori: inline styles, flexbox) like the link previews (ADR-0009).
// Colours, faces and marks come from lib/og. Until the owner decides on map data and tiles (ticket 22), the designs'
// OpenStreetMap plate is a stylised one: a paper sheet with a grid and the shops' public positions, nothing else. A
// story keeps 250px clear at the top and bottom (Instagram's safe area). Disclosures (the stamp, the counts line, the
// dashed-marker note) are at least 26px on a 1080-wide sheet (D-025). A headline takes at most two lines.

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
/** A size for text in a box `width` wide over `lines` lines (Space Grotesk 700 sets about 0.58em a letter). */
const fit = (text: string, width: number, max: number, lines = 1) =>
  Math.max(40, Math.min(max, Math.floor((width * lines) / (0.58 * Math.max(text.length, 1)))))
/** A headline in at most two lines at its fitted size; a longer one is cut, never spilled. */
const twoLines = (size: number): CSSProperties => ({
  ...display(size),
  lineHeight: 1.05,
  maxHeight: 2 * 1.05 * size,
  overflow: "hidden",
  wordBreak: "break-word",
})
const today = () => formatDate(new Date().toISOString().slice(0, 10)).replaceAll(" ", " ")
const counts = (demo: boolean) => format(demo ? s.demoCounts : s.counts, { date: today() })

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
  const box: CSSProperties = {
    ...flex,
    position: "absolute",
    width: cell,
    height: cell,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
  }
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
                ...box,
                left: m.x - cell / 2,
                top: m.y - cell / 2,
                background: colours.paper,
                border: `3px dashed ${colours.ink}`,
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
                ...box,
                left: m.x - cell / 2,
                top: m.y - cell / 2,
                background: colours.ink,
              }}
            >
              <div style={{ width: 12, height: 12, borderRadius: 6, background: colours.paper }} />
            </div>
          ),
        )}
      </div>
      {caption ? (
        <div style={{ ...mono, ...oneLine, fontSize: 26, color: on, marginTop: 14 }}>{caption}</div>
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
    {demo ? <Stamp colour={on} fontSize={fontSize >= 26 ? 26 : 18} /> : null}
  </div>
)

/** The foot: the mark, the wordmark and the maker credit (cap height ≤ 40%), and where the content comes from. */
function Signature({
  mark,
  on,
  muted,
  note,
  scale = 1,
}: {
  mark: string
  on: string
  muted: string
  note: string
  scale?: number
}) {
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
          fontSize: 26 * scale,
          color: muted,
          textAlign: "right",
          whiteSpace: "normal",
          maxWidth: 440 * scale,
        }}
      >
        {note}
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
  const place = `${data.place}:`
  if (size === "post")
    return (
      <Sheet size={size} ground={colours.vermillionInk}>
        <Head series={series} demo={data.demo} on={colours.paper} />
        {headline ? (
          <div
            style={{ ...twoLines(fit(headline, 940, 110, 2)), color: colours.paper, marginTop: 44 }}
          >
            {headline}
          </div>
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
                  fontSize: 26,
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
          note={counts(data.demo)}
        />
      </Sheet>
    )
  if (size === "story")
    return (
      <Sheet size={size} ground={colours.ground}>
        <Head series={series} demo={data.demo} on={colours.paper} />
        <div
          style={{
            ...twoLines(headline ? fit(headline, 936, 120, 2) : fit(place, 936, 190)),
            color: colours.vermillion,
            marginTop: 36,
          }}
        >
          {headline ?? place}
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
            height={600}
            colours={colours}
            caption={caption}
            on={colours.paper}
          />
        </div>
        <div
          style={{
            ...mono,
            fontSize: 26,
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
              fontSize: 26,
              color: colours.paper,
              marginTop: 10,
              whiteSpace: "normal",
            }}
          >
            {s.dashed}
          </div>
        ) : null}
        <div style={{ ...display(52, 500), color: colours.paper, marginTop: 32 }}>{s.cta}</div>
        <Signature
          mark={marks.reversed}
          on={colours.paper}
          muted={colours.paper}
          note={counts(data.demo)}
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
              ...twoLines(headline ? fit(headline, 560, 64, 2) : fit(place, 560, 104)),
              color: colours.vermillion,
              marginTop: 28,
            }}
          >
            {headline ?? place}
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
            note={counts(data.demo)}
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

/** Finishing Finder (COPY §10): the finishing, its approved definition, and the first shops that report it, labelled. */
export async function finishingCard(
  data: FinishingFinder,
  number: number,
  headline: string | null,
) {
  const { colours, marks } = await load()
  return (
    <Sheet size="post" ground={colours.ground}>
      <Head
        series={format(s.finishingSeries, {
          place: data.place ?? messages.admin.social.everywhere,
          n: issue(number),
        })}
        demo={data.demo}
        on={colours.paper}
      />
      <div
        style={{
          ...twoLines(headline ? fit(headline, 940, 64, 2) : 64),
          color: colours.vermillion,
          marginTop: 40,
        }}
      >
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
      <div style={{ ...flex, justifyContent: "space-between", marginTop: 36 }}>
        <div style={{ ...mono, fontSize: 26, color: colours.paper }}>{s.reportIt}</div>
        {data.shops.length < data.total ? (
          <div style={{ ...mono, fontSize: 26, color: colours.paper }}>
            {format(s.shownOf, { shown: data.shops.length, n: data.total })}
          </div>
        ) : null}
      </div>
      <div style={{ height: 2, background: colours.paper, marginTop: 12 }} />
      {data.shops.map((shop) => (
        <div
          key={shop.name}
          style={{
            ...flex,
            gap: 28,
            padding: "18px 0",
            borderBottom: `1px solid ${colours.muted}`,
          }}
        >
          <div style={{ ...column, flexGrow: 1, minWidth: 0 }}>
            <div style={{ ...display(40), ...oneLine, color: colours.paper }}>{shop.name}</div>
            <div style={{ ...mono, ...oneLine, fontSize: 22, color: colours.paper, marginTop: 10 }}>
              {shop.evidence}
            </div>
          </div>
          <div style={{ ...sans(30, 600), color: colours.paper, flexShrink: 0 }}>
            {shop.provision}
          </div>
        </div>
      ))}
      <div style={{ ...sans(22), color: colours.paper, marginTop: 18 }}>{s.notGuarantee}</div>
      <Signature
        mark={marks.reversed}
        on={colours.paper}
        muted={colours.paper}
        note={counts(data.demo)}
      />
    </Sheet>
  )
}

/** A shop spotlight: the shop's own published record, its capabilities only with their evidence labels (COPY §6). */
export async function spotlightCard(shop: ShopProfile, number: number, headline: string | null) {
  const { colours, marks } = await load()
  const text = shopCardText(shop)
  const demo = isDemoMode(process.env.DEMO_MODE) || text.demo
  return (
    <Sheet size="post" ground={colours.paper}>
      <Head series={format(s.spotlightSeries, { n: issue(number) })} demo={demo} on={colours.ink} />
      {headline ? (
        <div
          style={{
            ...twoLines(fit(headline, 940, 64, 2)),
            color: colours.vermillionInk,
            marginTop: 44,
          }}
        >
          {headline}
        </div>
      ) : null}
      {/* The place only: no catalogue number beside the series number (the D-025 re-review). */}
      <div style={{ ...mono, fontSize: 26, color: colours.muted, marginTop: 44 }}>{text.place}</div>
      <div style={{ ...twoLines(fit(text.name, 940, 150, 2)), color: colours.ink, marginTop: 18 }}>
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
      <Signature
        mark={marks.colour}
        on={colours.ink}
        muted={colours.muted}
        note={format(s.published, { date: today() })}
      />
    </Sheet>
  )
}

/**
 * A shop's share image (ticket 45, FR-018; the approved D-025 share designs): the vermillion band, the shop as hero, its
 * place (saying when the exact location is not public), up to three capabilities with their provision and evidence
 * label (known provisions first, "Not confirmed" said as such), its own public position on the plate, and "Find us on
 * Print Shop Atlas". A story keeps 250px at the top and bottom clear and a band above the foot free for a link sticker.
 * The link-preview size is the shop's link preview (lib/og).
 */
export async function shareCard(shop: ShopProfile, marker: Marker | null, size: "post" | "story") {
  const { colours, marks } = await load()
  const demo = isDemoMode(process.env.DEMO_MODE) || shop.isDemo
  const capabilities = [...shop.capabilities]
    .sort((a, b) => Number(a.provision === "unknown") - Number(b.provision === "unknown"))
    .slice(0, 3)
  const where =
    shop.precision === "exact"
      ? shop.place
      : format(shop.precision === "city" ? s.cityLevel : s.notOnMap, { place: shop.place })
  const story = size === "story"
  const plate = story ? 420 : 320
  return (
    <div style={{ ...column, width: "100%", height: "100%", background: colours.paper }}>
      <div
        style={{
          ...flex,
          alignItems: "center",
          gap: 20,
          background: colours.vermillionInk,
          padding: story ? "250px 72px 32px" : "24px 64px",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws this <img>, not a browser */}
        <img src={marks.reversed} width={52} height={52} alt="" />
        <div style={{ ...display(44, 700), color: colours.paper }}>{s.listedOn}</div>
      </div>
      <div
        style={{
          ...column,
          flexGrow: 1,
          padding: story ? "48px 72px 250px" : "48px 64px 48px",
        }}
      >
        <div style={{ ...mono, fontSize: 26, color: colours.muted }}>
          {format(s.printShopIn, { place: shop.place })}
        </div>
        <div
          style={{
            ...twoLines(fit(shop.name, 940, 140, 2)),
            color: colours.ink,
            marginTop: 16,
          }}
        >
          {shop.name}
        </div>
        <div style={{ ...sans(32, 600), color: colours.ink, marginTop: 20 }}>{where}</div>
        <div style={{ height: 2, background: colours.ink, marginTop: 28 }} />
        <div style={{ ...flex, gap: 40, marginTop: 28 }}>
          <div style={{ ...column, flexGrow: 1, minWidth: 0 }}>
            <div style={{ ...mono, fontSize: 26, color: colours.muted }}>
              {s.capabilitiesListed}
            </div>
            {capabilities.length ? (
              capabilities.map((c) => (
                <div
                  key={c.id}
                  style={{
                    ...column,
                    padding: "18px 0",
                    borderTop: `1px solid ${colours.line}`,
                    marginTop: 12,
                  }}
                >
                  <div style={{ ...flex, gap: 14, alignItems: "baseline" }}>
                    <div style={{ ...display(40), ...oneLine, color: colours.ink }}>{c.label}</div>
                    <div style={{ ...sans(28), color: colours.muted, flexShrink: 0 }}>
                      {provisionLabel(c.provision)}
                    </div>
                  </div>
                  <div
                    style={{
                      ...mono,
                      fontSize: 22,
                      color: colours.muted,
                      marginTop: 8,
                      whiteSpace: "normal",
                    }}
                  >
                    {evidenceLabel(c)}
                  </div>
                </div>
              ))
            ) : (
              <div style={{ ...sans(28), color: colours.muted, marginTop: 16 }}>
                {s.noCapabilities}
              </div>
            )}
          </div>
          <Plate
            markers={marker ? [marker] : []}
            width={plate}
            height={plate}
            colours={colours}
            on={colours.ink}
          />
        </div>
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
            <div style={{ ...display(52), color: colours.ink, lineHeight: 1.05, maxWidth: 460 }}>
              {s.findUs}
            </div>
            <div style={{ ...mono, fontSize: 26, color: colours.muted, marginTop: 12 }}>
              {s.linkInBio}
            </div>
          </div>
          <div style={{ ...column, alignItems: "flex-end", gap: 12, flexShrink: 0 }}>
            {demo ? <Stamp colour={colours.ink} fontSize={26} /> : null}
            <div style={{ ...sans(22), color: colours.muted }}>{messages.og.maker}</div>
          </div>
        </div>
      </div>
    </div>
  )
}
