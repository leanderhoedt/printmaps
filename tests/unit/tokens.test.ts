import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// The brand authority is docs/brand/DESIGN-TOKENS.md §1; app/tokens.css must mirror it (ADR-0006).
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")

// Rows look like: | `--paper` | `#F7F4ED` | `#151A1D` | Page backdrop |   (colour tokens and map tokens)
const docRows = [
  ...read("docs/brand/DESIGN-TOKENS.md").matchAll(
    /^\|\s*`(--[a-z0-9-]+)`\s*\|\s*`(#[0-9A-Fa-f]{6})`\s*\|\s*`(#[0-9A-Fa-f]{6})`\s*\|/gm,
  ),
].map(([, name, light, dark]) => ({ name, light: light.toUpperCase(), dark: dark.toUpperCase() }))

// Text of the { ... } block that follows the first match of `opener`, with nested braces balanced.
function block(css: string, opener: RegExp): string {
  const start = css.search(opener)
  expect(start, `block ${opener} exists in tokens.css`).toBeGreaterThanOrEqual(0)
  const open = css.indexOf("{", start)
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i)
  }
  throw new Error(`unbalanced block ${opener}`)
}

const value = (body: string, name: string) =>
  body.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})\\s*;`))?.[1]?.toUpperCase()

describe("app/tokens.css mirrors docs/brand/DESIGN-TOKENS.md §1", () => {
  const css = read("app/tokens.css")
  const light = block(css, /^:root\s*\{/m)
  const dark = block(css, /:root\[data-theme="dark"\]\s*\{/)
  const darkSystem = block(css, /:root:not\(\[data-theme="light"\]\)\s*\{/)

  it("finds every colour and map token in the doc", () => {
    expect(docRows.length).toBeGreaterThanOrEqual(20)
  })

  it.each(docRows)("$name: light $light, dark $dark", ({ name, light: l, dark: d }) => {
    expect(value(light, name), "light").toBe(l)
    expect(value(dark, name), "dark (data-theme)").toBe(d)
    expect(value(darkSystem, name), "dark (system preference)").toBe(d)
  })

  it("keeps the logo point fixed at #C2381F in every theme (DESIGN-TOKENS §6)", () => {
    expect(value(css, "--logo-point")).toBe("#C2381F")
    expect(dark).not.toContain("--logo-point")
    expect(darkSystem).not.toContain("--logo-point")
  })

  it("keeps the logo grounds fixed at the light theme's paper and ink (DESIGN-TOKENS §6, D-041)", () => {
    expect(value(css, "--logo-ground")).toBe(value(light, "--paper"))
    expect(value(css, "--logo-ground-ink")).toBe(value(light, "--ink"))
    for (const block of [dark, darkSystem]) expect(block).not.toContain("--logo-ground")
  })
})
