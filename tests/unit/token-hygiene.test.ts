import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// docs/02-BRAND-SYSTEM.md "Tailwind and shadcn/ui integration", rules 1 and 5: components use brand tokens only.
// Raw colours, arbitrary colour/shadow/size utilities, Tailwind's default palette, text scale and breakpoints, fixed
// durations, numeric z-index and `dark:` overrides belong in app/tokens.css and app/globals.css, never in components.
const root = new URL("../../", import.meta.url)
const dirs = ["app", "components", "lib"]
const files = dirs.flatMap((dir) =>
  (readdirSync(new URL(`${dir}/`, root), { recursive: true }) as string[])
    .filter((f) => /\.(ts|tsx)$/.test(f))
    .map((f) => `${dir}/${f}`),
)

const before = String.raw`(?:^|[\s"'\x60:!])`
const rules: [string, RegExp][] = [
  ["raw colour", /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(|\bcolor-mix\(/],
  [
    "arbitrary colour, shadow, size or width utility",
    new RegExp(
      `${before}-?(?:bg|text|border|shadow|outline|fill|stroke|from|via|to|decoration|caret|accent)-\\[`,
    ),
  ],
  ["arbitrary radius", new RegExp(`${before}rounded(?:-[a-z]{1,2})?-\\[`)],
  [
    "default Tailwind palette",
    new RegExp(
      `${before}(?:bg|text|border|ring|outline|fill|stroke|from|via|to)-(?:white|black|(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\\d{2,3})\\b`,
    ),
  ],
  ["default text scale", new RegExp(`${before}text-(?:xs|sm|base|lg|xl|[2-9]xl)\\b`)],
  ["fixed duration (use duration-(--t-fast), -base or -slow)", new RegExp(`${before}duration-\\d`)],
  [
    "numeric z-index (use z-(--z-layer); z-10 is allowed inside a component)",
    new RegExp(`${before}z-(?!10\\b)\\d`),
  ],
  ["sm: breakpoint (not a brand breakpoint)", new RegExp(`${before}(?:[a-z-]+:)*sm:(?=[^\\s"'])`)],
  [
    "transition-colors or transition-all (they fade the focus ring in from currentColor: use t-fade)",
    new RegExp(`${before}transition-(?:colors|all)(?=[\\s"'\\x60]|$)`),
  ],
  ["dark: colour override (tokens swap by themselves)", new RegExp(`${before}dark:`)],
  [
    "ring utility (focus is the global outline)",
    new RegExp(`${before}(?:[a-z-]+:)*ring-[0-9a-z/\\[]+`),
  ],
]

const strip = (source: string) =>
  source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|\s)\/\/.*$/gm, "$1")

describe("components use brand tokens only", () => {
  it("scans the app, component and lib sources", () => {
    expect(files.length).toBeGreaterThan(20)
  })

  it.each(rules)("no %s", (_name, pattern) => {
    const hits = files.flatMap((file) =>
      strip(readFileSync(new URL(file, root), "utf8"))
        .split("\n")
        .flatMap((line, i) =>
          pattern.test(line) ? [`${file}:${i + 1}: ${line.trim().slice(0, 120)}`] : [],
        ),
    )
    expect(hits).toEqual([])
  })
})
