import type { messages } from "@/lib/messages"

// The press kit's logo files (ticket 46, FR-044): copies of the files in docs/brand/logo (LOGO-SPEC §4), served from
// public/brand. tests/unit/press-kit.test.ts checks each copy against its source and each PNG's size.
type Label = keyof typeof messages.press.formats
export type LogoFile = { href: string; label: Label; width?: number; height?: number } // PNGs carry their size
export type LogoEntry = {
  key: keyof typeof messages.press.files
  ground: "paper" | "ink" // the ground the files are drawn for
  preview: { src: string; width: number; height: number } // shown at this size (CSS px), scaled down to fit
  files: LogoFile[]
}

const png = (name: string, width: number, height: number): LogoFile => ({
  href: `/brand/${name}`,
  label: "png",
  width,
  height,
})
const svg = (name: string, label: Label = "svg"): LogoFile => ({ href: `/brand/${name}`, label })

export const LOGO_FILES: LogoEntry[] = [
  {
    key: "lockup",
    ground: "paper",
    preview: { src: "/brand/psa-lockup-horizontal.png", width: 372, height: 96 },
    files: [
      png("psa-lockup-horizontal-4x.png", 1988, 512),
      png("psa-lockup-horizontal.png", 497, 128),
    ],
  },
  {
    key: "lockupReversed",
    ground: "ink",
    preview: { src: "/brand/psa-lockup-horizontal-reversed.png", width: 372, height: 96 },
    files: [
      png("psa-lockup-horizontal-reversed-4x.png", 1988, 512),
      png("psa-lockup-horizontal-reversed.png", 497, 128),
    ],
  },
  {
    key: "lockupStacked",
    ground: "paper",
    preview: { src: "/brand/psa-lockup-stacked.png", width: 175, height: 112 },
    files: [png("psa-lockup-stacked-4x.png", 1616, 1036), png("psa-lockup-stacked.png", 404, 259)],
  },
  {
    key: "mark",
    ground: "paper",
    preview: { src: "/brand/psa-mark.svg", width: 80, height: 80 },
    files: [svg("psa-mark.svg"), png("psa-mark-512.png", 512, 512)],
  },
  {
    key: "markReversed",
    ground: "ink",
    preview: { src: "/brand/psa-mark-reversed.svg", width: 80, height: 80 },
    files: [svg("psa-mark-reversed.svg"), png("psa-mark-reversed-512.png", 512, 512)],
  },
  {
    key: "markOneColour",
    ground: "paper",
    preview: { src: "/brand/psa-mark-mono-ink.svg", width: 80, height: 80 },
    files: [svg("psa-mark-mono-ink.svg", "svgInk"), svg("psa-mark-mono-paper.svg", "svgPaper")],
  },
  {
    key: "markSmall",
    ground: "paper",
    // At its use size: the small mark is for 24px and below (LOGO-SPEC §3).
    preview: { src: "/brand/psa-mark-small-24.svg", width: 24, height: 24 },
    files: [
      svg("psa-mark-small-24.svg", "svgGrid24"),
      svg("psa-mark-small.svg", "svgGrid16"),
      svg("psa-mark-small-reversed.svg", "svgReversed"),
    ],
  },
  {
    key: "avatar",
    ground: "paper",
    preview: { src: "/brand/psa-social-avatar-512.png", width: 96, height: 96 },
    files: [png("psa-social-avatar-512.png", 512, 512)],
  },
]
