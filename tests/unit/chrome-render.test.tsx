import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it } from "vitest"

import { DemoRibbon, SiteFooter } from "../../components/brand/site-chrome"

// Ticket 04, rendered on the server: the demo ribbon shows exactly when demo mode is on, and the maker credit links
// PREPTA only when a URL is configured (the e2e build has neither switch off and no URL, so both cases are here).
const env = { ...process.env }
afterEach(() => {
  process.env = { ...env }
})

describe("demo ribbon", () => {
  it.each([
    ["true", true],
    ["false", false],
    [undefined, false],
  ])("DEMO_MODE=%s → shown: %s", (value, shown) => {
    if (value === undefined) delete process.env.DEMO_MODE
    else process.env.DEMO_MODE = value
    expect(renderToStaticMarkup(<DemoRibbon />).includes("Illustrative · demo data")).toBe(shown)
  })
})

describe("footer maker credit", () => {
  it("keeps PREPTA as plain text without a URL", () => {
    delete process.env.NEXT_PUBLIC_PREPTA_URL
    const html = renderToStaticMarkup(<SiteFooter items={[]} />)
    expect(html).toContain("a project by PREPTA. Listings are never ranked")
    expect(html).not.toContain("prepta.example")
  })

  it("links PREPTA, in a new tab and announced, with only the referral parameters", () => {
    process.env.NEXT_PUBLIC_PREPTA_URL = "https://prepta.example/tools?ref=x"
    const html = renderToStaticMarkup(<SiteFooter items={[]} />)
    expect(html).toContain(
      '<a href="https://prepta.example/tools?utm_source=print-shop-atlas&amp;utm_medium=referral&amp;utm_campaign=maker-credit" target="_blank" rel="noopener noreferrer">PREPTA',
    )
    expect(html).toContain('<span class="sr-only"> (opens in a new tab)</span>')
  })
})
