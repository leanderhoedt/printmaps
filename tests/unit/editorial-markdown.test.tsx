import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { MarkdownBody, parseEditorialPage } from "../../components/editorial/markdown"

// Ticket 17: the editorial renderer never injects HTML, opens only safe external links in a new tab, and fails loudly
// on Markdown outside its format instead of dropping text from a page.
const render = (body: string) =>
  renderToStaticMarkup(
    <MarkdownBody tokens={parseEditorialPage(`# Title\n\nLede.\n\n${body}`, "test").body} />,
  )

describe("editorial Markdown", () => {
  it("reads the title and the lede as plain text, and fixes anchors with {#id}", () => {
    const page = parseEditorialPage("# Title\n\nThe lede.\n\n## Section {#fixed}\n", "test")
    expect([page.title, page.lede]).toEqual(["Title", "The lede."])
    expect(render("## Section {#fixed}")).toContain('<h2 id="fixed"')
    expect(parseEditorialPage("# Issue \\#1\n\nLede.\n", "test").title).toBe("Issue #1")
    expect(() => parseEditorialPage("Lede first.\n\n# Title\n", "test")).toThrow(/# title/)
    expect(() => parseEditorialPage("# Title\n\nA **bold** lede.\n", "test")).toThrow(/strong/)
  })

  it("links: site paths stay in the tab; https opens a new tab with rel and a note", () => {
    expect(render("[About](/about)")).toContain('href="/about"')
    const external = render("[Docs](https://example.org/x)")
    expect(external).toContain('target="_blank"')
    expect(external).toContain('rel="noopener noreferrer"')
    expect(external).toContain("(opens in a new tab)")
  })

  it("throws on raw HTML, unsafe links and structure the format does not support", () => {
    for (const body of [
      "<script>alert(1)</script>",
      "Text <b>inline</b>.",
      "[x](javascript:alert(1))",
      "[x](//example.org)", // protocol-relative: not a site path, not a full https URL
      "[x](/\\example.org)",
      "![image](/a.png)",
      "> quote",
      "    code",
      "---",
      "- item\n  - nested",
      "- item\n\n  second paragraph",
      "## A **bold** heading",
    ])
      expect(() => render(body), body).toThrow(/not part of the editorial Markdown format/)
  })
})
