import { normalize, type PlaceAnswer, type Places } from "../../lib/places"

// A gazetteer double for unit tests of the parsers: what lookup_places (migrations 0050, 0051) answers, over a small
// inline list, for Belgian-style four-digit postal codes. tests/integration/place-lookup.test.ts and
// same-named-places.test.ts hold the database to the same rules.
export type FixturePlace = {
  slug: string
  name_en: string
  name_nl: string | null
  name_fr: string | null
  name_de: string | null
  aliases: string[]
  postal_codes: string[]
  country?: string
  region?: string | null
}
const COUNTRY_NAMES: Record<string, string> = {
  BE: "Belgium",
  NL: "Netherlands",
  LU: "Luxembourg",
  US: "United States",
  IT: "Italy",
}

export function fixturePlaces(list: FixturePlace[]): Places {
  const names = (p: FixturePlace) =>
    [p.name_en, p.name_nl, p.name_fr, p.name_de, ...p.aliases]
      .filter((name): name is string => !!name)
      .map(normalize)
  const slugs = (fits: (p: FixturePlace) => boolean) =>
    list
      .filter(fits)
      .map((p) => p.slug)
      .sort()
      .slice(0, 20)
  const answer = (input: string): PlaceAnswer => {
    const key = normalize(input)
    const postal = /^(\d{4})(?: ?[a-z]{2})?$/.exec(key)?.[1]
    const exact = key
      ? slugs((p) => (postal ? p.postal_codes.includes(postal) : names(p).includes(key)))
      : []
    return {
      slug: list.some((p) => p.slug === input),
      postal: Boolean(postal),
      exact,
      // Two characters as Postgres counts them: code points.
      prefix:
        exact.length || postal || [...key].length < 2
          ? []
          : slugs((p) => names(p).some((name) => name.startsWith(key))),
    }
  }
  return {
    answer,
    exact: answer,
    inCountry: (input, country) => {
      const found = answer(input)
      const there = (slug: string) =>
        (list.find((p) => p.slug === slug)?.country ?? "BE") === country
      return { ...found, slug: found.slug && there(input), exact: found.exact.filter(there) }
    },
    place: (slug) => {
      const p = list.find((p) => p.slug === slug)
      const country = p?.country ?? "BE"
      return (
        p && {
          id: p.slug,
          slug: p.slug,
          country,
          name_en: p.name_en,
          region: p.region ?? null,
          country_name: COUNTRY_NAMES[country] ?? country,
        }
      )
    },
  }
}
