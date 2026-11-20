import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { describe, expect, it } from "vitest"

// O-4 (owner 2026-11-19; docs/review/CSP-RISK-2026-11-20.md): the page policy still allows inline <script> elements
// (Next.js's own inline data needs it), so what bounds that risk is that the code writes no HTML from data. This keeps
// it so: any way of turning a string into markup or code fails here, except the three JSON-LD blocks, whose JSON is
// escaped by jsonLdScript (lib/shops/json-ld.ts). A new sink needs a security review and an entry in that record.
const SINK =
  /dangerouslySetInnerHTML|\.innerHTML\b|\.outerHTML\b|insertAdjacentHTML|document\.write|new Function\(|\beval\(|createContextualFragment|setHTMLUnsafe|\bsrcdoc\b|DOMParser|createElement\(\s*["'`]script/
const ALLOWED = /dangerouslySetInnerHTML=\{\{ __html: jsonLdScript\(/

const sinksIn = (text: string) =>
  text.split("\n").filter((line) => SINK.test(line) && !ALLOWED.test(line))

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : /\.(ts|tsx|mjs|js)$/.test(entry.name)
        ? [join(dir, entry.name)]
        : [],
  )

describe("no HTML from data", () => {
  it("finds a sink when there is one", () => {
    expect(sinksIn("el.innerHTML = name")).toHaveLength(1)
    expect(sinksIn('const s = document.createElement("script")')).toHaveLength(1)
    expect(sinksIn("<div dangerouslySetInnerHTML={{ __html: text }} />")).toHaveLength(1)
    expect(sinksIn("<script dangerouslySetInnerHTML={{ __html: jsonLdScript(data) }} />")).toEqual(
      [],
    )
  })

  it("the app, its components and libraries write no HTML from data but escaped JSON-LD", () => {
    const found = [
      ...["app", "components", "lib"].flatMap((dir) => files(dir)),
      "proxy.ts",
      "instrumentation.ts",
    ].flatMap((file) =>
      sinksIn(readFileSync(file, "utf8")).map((line) => `${file}: ${line.trim()}`),
    )
    expect(found).toEqual([])
  })
})
