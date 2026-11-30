import { describe, expect, it } from "vitest"

import type { FacetOptions } from "../../lib/discovery/query"
import { suggestNames } from "../../lib/discovery/suggest"
import { fixturePlaces, type FixturePlace } from "../support/places"

// Ticket 19 (COMPONENT-STATES §2): places and specialties the box suggests, by the start of a name, or of the last word after a
// place or specialty, each a link to the search it stands for. Shops come from the server's name search (e2e).
const place = (slug: string, name_en: string, more: Partial<FixturePlace> = {}): FixturePlace => ({
  slug,
  name_en,
  name_nl: null,
  name_fr: null,
  name_de: null,
  aliases: [],
  postal_codes: [],
  ...more,
})
const PLACES = fixturePlaces([
  place("ghent", "Ghent", { name_nl: "Gent", name_fr: "Gand", region: "Flemish Region" }),
  place("genk", "Genk", { region: "Flemish Region" }),
])
const FACETS: FacetOptions = {
  process: [{ id: "digital", label: "Digital", members: [{ id: "digital", label: "Digital" }] }],
  product: [],
  finishing: [
    {
      id: "cutting",
      label: "Cutting",
      members: [
        { id: "die_cutting", label: "Die cutting", aliases: ["stansen"] },
        { id: "kiss_cutting", label: "Kiss cutting" },
      ],
    },
  ],
  region: [],
  trade: false,
}

describe("suggestNames (ticket 19)", () => {
  it("suggests places and specialties by the start of a name, each with its search", () => {
    expect(suggestNames("Gen", PLACES, FACETS)).toEqual([
      { kind: "place", label: "Genk, Flemish Region, Belgium", href: "/explore?place=genk" },
      { kind: "place", label: "Ghent, Flemish Region, Belgium", href: "/explore?place=ghent" },
    ])
  })

  it("keeps a place or specialty read before the last word, and only then suggests for the last word", () => {
    expect(suggestNames("Gent dig", PLACES, FACETS)).toEqual([
      { kind: "specialty", label: "Digital, Ghent", href: "/explore?place=ghent&process=digital" },
    ])
    expect(suggestNames("digital stan", PLACES, FACETS)).toEqual([
      {
        kind: "specialty",
        label: "Die cutting, Digital",
        href: "/explore?process=digital&finishing=die_cutting",
      },
    ])
    expect(suggestNames("digital Gen", PLACES, FACETS).map((s) => s.href)).toEqual([
      "/explore?place=genk&process=digital",
      "/explore?place=ghent&process=digital",
    ])
    expect(suggestNames("Demo dig", PLACES, FACETS)).toEqual([])
  })

  it("offers a group and its members apart, and a reviewed alias leads to its term", () => {
    expect(suggestNames("kiss", PLACES, FACETS)).toEqual([
      { kind: "specialty", label: "Kiss cutting", href: "/explore?finishing=kiss_cutting" },
    ])
    expect(suggestNames("stan", PLACES, FACETS)).toEqual([
      { kind: "specialty", label: "Die cutting", href: "/explore?finishing=die_cutting" },
    ])
    expect(suggestNames("cut", PLACES, FACETS).map((s) => s.label)).toEqual(["Cutting"])
  })

  it("suggests nothing for a single character, counted as Postgres counts (one astral letter is one)", () => {
    expect(suggestNames("g", PLACES, FACETS)).toEqual([])
    const astral = fixturePlaces([place("tap-astral", "𝔸𝔹tap")])
    expect(suggestNames("𝔸", astral, FACETS)).toEqual([])
    expect(suggestNames("𝔸𝔹", astral, FACETS)).toEqual([
      { kind: "place", label: "𝔸𝔹tap, Belgium", href: "/explore?place=tap-astral" },
    ])
  })
})
