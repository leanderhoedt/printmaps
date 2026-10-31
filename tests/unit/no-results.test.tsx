import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { NoResults } from "../../components/discovery/no-results"

// Ticket 08 (COMPONENT-STATES §3, COPY §5): the empty result says so, offers Clear filters only when a query can be
// cleared, and always offers Add a shop.
describe("NoResults", () => {
  it("says there is no perfect match and offers Add a shop", () => {
    const html = renderToStaticMarkup(<NoResults canClear={false} />)
    expect(html).toContain("No perfect match.")
    expect(html).toContain("Try fewer filters, or suggest a printer we&#x27;ve missed.")
    expect(html).toContain('href="/add-shop"')
    expect(html).not.toContain("Clear filters")
  })

  it("offers Clear filters back to an empty query when there is one to clear", () => {
    const html = renderToStaticMarkup(<NoResults canClear />)
    expect(html).toContain('href="/explore"')
    expect(html).toContain("Clear filters")
  })
})
