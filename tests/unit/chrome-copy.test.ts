import { readFileSync } from "node:fs"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import { isDemoMode } from "../../lib/demo-mode"
import { messages } from "../../lib/messages"
import { PREPTA_UTM, preptaHref } from "../../lib/prepta"

// Ticket 04: the chrome and the system pages take every user-facing string from the message catalogue
// (messages/en/, seeded from COPY.md), so Dutch and French can follow without touching components.
const FILES = [
  "components/brand/site-chrome.tsx",
  "components/brand/site-nav.tsx",
  "components/brand/logo.tsx",
  "app/not-found.tsx",
  "app/error.tsx",
  "app/layout.tsx",
  "components/editorial/markdown.tsx",
  "app/about/page.tsx",
  "app/methodology/page.tsx",
  "app/login/page.tsx",
  "components/auth/sign-in-form.tsx",
  "components/auth/sign-in-notice.tsx",
  "components/brand/alert-banner.tsx",
  "app/add-shop/page.tsx",
  "components/nominations/nomination-form.tsx",
  "app/press/page.tsx",
  "components/press/logo-downloads.tsx",
  "app/explore/page.tsx",
  "components/discovery/shop-card.tsx",
  "components/discovery/search-form.tsx",
  "components/discovery/no-results.tsx",
  "app/shops/[slug]/page.tsx",
  "components/shop/capability-sheet.tsx",
]
// Attributes that never hold copy. Every other attribute counts as copy when its value has words, so props of custom
// components (eyebrow, lede, label) are checked too.
const TECHNICAL = new Set([
  "className",
  "events", // ActivityBeacon: event names and dimensions (ticket 44), never shown
  "kind", // SystemPage: which system page it is, for the e2e guard (owner 2026-11-19, section 11), never shown
  "data-activity", // where a website click was (ticket 44), never shown
  "href",
  "id",
  "aria-labelledby",
  "action",
  "method",
  "scope",
  "key",
  "side",
  "variant",
  "size",
  "place",
  "rel",
  "target",
  "type",
  "role",
  "src",
  "viewBox",
  "d",
  "fill",
  "shapeRendering",
  "focusable",
  "tabIndex",
  "asChild",
  "aria-hidden",
  "aria-current",
  "aria-describedby",
  "lang",
  "aria-controls",
  "aria-expanded",
  "name",
  "htmlFor",
  "autoComplete",
  "seed",
  "inputMode",
])
const COMPARISONS = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.InKeyword, // `"email" in state`
])
const words = (text: string) => /[A-Za-z]{2,}/.test(text)
// Outside JSX, a string is copy when it reads like a sentence (a capital followed by a lowercase letter): class lists,
// ids and placeholder keys are lowercase.
const sentence = (text: string) => /[A-Z][a-z]/.test(text)
const isString = (node: ts.Node) =>
  ts.isStringLiteral(node) ||
  ts.isNoSubstitutionTemplateLiteral(node) ||
  ts.isTemplateExpression(node)
// A template's own text: its literal parts, without the embedded expressions (`${Math.floor(n)}` is code, not copy).
const textOf = (node: ts.Node) =>
  ts.isTemplateExpression(node)
    ? [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join("")
    : ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
      ? node.text
      : node.getText()

/** Hard-coded copy in a TSX file, parsed with TypeScript: JSX text, any string in JSX children or copy attributes
 * (ternaries and `&&` included), and sentence-like strings anywhere else (constants, default parameters). */
function hardCodedStrings(code: string): string[] {
  const found: string[] = []
  // Where a string ends up: a JSX attribute or JSX child it renders into, or neither. A string passed as an argument
  // or constructor (`around`, `cn`, `cva`, `new Error` …) is not rendered itself.
  const renderedIn = (node: ts.Node) => {
    for (let n = node; n.parent; n = n.parent) {
      const parent = n.parent
      if (
        (ts.isCallExpression(parent) || ts.isNewExpression(parent)) &&
        parent.arguments?.some((a) => a === n)
      )
        return "argument"
      // An operand of a comparison (`link === "invalid"`, `"email" in state`) is compared, not rendered.
      if (ts.isBinaryExpression(parent) && COMPARISONS.has(parent.operatorToken.kind))
        return "argument"
      if (ts.isJsxAttribute(parent)) return parent
      if (
        ts.isJsxExpression(parent) &&
        (ts.isJsxElement(parent.parent) || ts.isJsxFragment(parent.parent))
      )
        return "child"
    }
    return undefined
  }
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) && words(node.text)) found.push(node.text.trim())
    const skip =
      !node.parent ||
      ts.isImportDeclaration(node.parent) ||
      ts.isExportDeclaration(node.parent) ||
      ts.isExpressionStatement(node.parent) ||
      ts.isLiteralTypeNode(node.parent) // a type, such as Pick<Props, "searchParams">
    if (isString(node) && !skip) {
      const text = textOf(node)
      const target = renderedIn(node)
      if (target === "child") {
        if (words(text)) found.push(text)
      } else if (target && target !== "argument") {
        const name = target.name.getText()
        if (!TECHNICAL.has(name) && !name.startsWith("data-") && words(text)) found.push(text)
      } else if (target === undefined && sentence(text)) found.push(text)
    }
    ts.forEachChild(node, visit)
  }
  visit(ts.createSourceFile("chrome.tsx", code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX))
  return found
}

describe("chrome copy", () => {
  it.each(FILES)("%s has no hard-coded user-facing strings", (file) => {
    const code = readFileSync(new URL(`../../${file}`, import.meta.url), "utf8")
    expect(hardCodedStrings(code)).toEqual([])
  })

  it("finds every form of hard-coded copy, and only copy", () => {
    const code = `
      "use client"
      import { x } from "./x"
      const T = "Saved"
      const a = (x: number, b: number) => x > b && b < x
      const fail = () => new Error("Developer message, never rendered")
      type P = Pick<Props, "searchParams">
      const clock = \`\${Math.floor(n / 60)}:\${n % 60}\`
      const said = \`Hello \${name}\`
      const C = ({ name, ok, err, closeLabel = "Close" }: Props) => (
        <div className={cn("flex gap-2", ok && "mt-4")} data-slot="x" aria-current={ok ? "page" : undefined}>
          <a href="https://x.example">Visit us</a>
          <p>Hello {name}</p>
          <span>{\`Menu\`}</span>
          <span>{ok ? "Done" : "Failed"}</span>
          <span>{err && "Broke"}</span>
          <span>{T}</span>
          <Page eyebrow="Error" lede={"Try later."} />
          <svg viewBox="0 0 32 32" shapeRendering="crispEdges"><path d="M1 8h5v2H1zM8 1h2v5H8z" /></svg>
          <button aria-label={"Open"} title='Shut'>{around(name, "maker")}</button>
          <input id="email" name="Email" autoComplete="email" disabled={name === "Locked"} />
          <label htmlFor="Email">{"Email"}</label>
        </div>
      )`
    expect(hardCodedStrings(code)).toEqual([
      "Saved",
      "Hello ", // a template's literal text; the clock template has none
      "Close",
      "Visit us",
      "Hello",
      "Menu",
      "Done",
      "Failed",
      "Broke",
      "Error",
      "Try later.",
      "Open",
      "Shut",
      "Email",
    ])
  })

  it("carries the approved maker credit and chrome strings (COPY §2, §4, §13)", () => {
    expect(messages.brand.longAttribution.replace("{maker}", messages.brand.maker)).toBe(
      "Print Shop Atlas is a free print-industry resource, a project by PREPTA. Listings are never ranked by commercial affiliation.",
    )
    expect(Object.values(messages.nav)).toEqual([
      "Explore",
      "About",
      "Add a shop",
      "For shop owners",
      "Stories",
    ])
    expect(Object.values(messages.footer)).toEqual([
      "Methodology",
      "Privacy",
      "Terms",
      "Corrections",
      "Contact",
      "Press",
      "Removal and privacy",
    ])
    expect(messages.system.notFoundTitle).toBe("This page isn’t available.")
  })
})

describe("PREPTA link (COPY §4, FR-033)", () => {
  it("stays plain text without a safe https URL", () => {
    for (const value of [
      undefined,
      "",
      "not a url",
      "http://prepta.example",
      "javascript:alert(1)",
    ])
      expect(preptaHref(value), String(value)).toBeNull()
  })

  it("carries only the documented static referral parameters", () => {
    const url = new URL(preptaHref("https://prepta.example/tools?utm_source=other&ref=x#top")!)
    expect(url.origin + url.pathname + url.hash).toBe("https://prepta.example/tools")
    expect(Object.fromEntries(url.searchParams)).toEqual(PREPTA_UTM)
  })
})

describe("demo mode", () => {
  it("is on only for DEMO_MODE=true", () => {
    expect([undefined, "", "false", "1", "TRUE", "true"].map(isDemoMode)).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ])
  })
})
