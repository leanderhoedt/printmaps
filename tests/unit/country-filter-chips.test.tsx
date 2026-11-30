import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { CountryFilter } from "../../components/admin/country-filter"

// Geo-expansion ticket 08 review (COMPONENT-STATES §2 "Filter chip", docs/02 rule 6): the chosen country is never told
// apart by colour alone, and the filter adds no second primary action.
describe("the country filter's chips", () => {
  const html = renderToStaticMarkup(
    <CountryFilter
      path="/admin/claims"
      view={{
        selected: "NL",
        total: 3,
        options: [
          { code: "BE", name: "Belgium", count: 2 },
          { code: "NL", name: "Netherlands", count: 1 },
        ],
      }}
      note="Counts show what is waiting."
    />,
  )
  const links = html.match(/<a [^>]*>.*?<\/a>/g)!

  it("marks the current one with aria-current and a tick, and only that one", () => {
    expect(links).toHaveLength(3)
    expect(links.map((a) => a.includes('aria-current="page"'))).toEqual([false, false, true])
    expect(links.map((a) => a.includes("<svg"))).toEqual([false, false, true])
    expect(links[2]).toContain('aria-hidden="true"')
  })

  it("uses the filter chip, not a primary button", () => {
    for (const a of links) {
      expect(a).toContain("rounded-full")
      expect(a).not.toContain("bg-primary")
    }
  })
})
