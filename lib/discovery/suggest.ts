import { normalize, resolvePlace, type PlaceNames } from "@/lib/places"

import { exploreHref, FACETS, type FacetOptions } from "./query"

/*
 * Ticket 19 (COMPONENT-STATES §2 search suggestions): what the search box suggests while typing, each with its kind and
 * the link it opens. Places and specialties come from the gazetteer and the active taxonomy (labels and reviewed
 * aliases, by the start of a word); shops from the server's name search. A suggestion is a link to a search the box
 * could also reach, never a new kind of result, and implies nothing about a shop.
 */
export type Suggestion = { kind: "place" | "specialty" | "shop"; label: string; href: string }

const EACH = 4

/** Places and specialties whose names start with the text, or with its last word. */
export function suggestNames(
  text: string,
  places: PlaceNames[],
  facets: FacetOptions,
): Suggestion[] {
  const query = normalize(text)
  if (query.length < 2) return []
  const last = query.split(" ").at(-1)!
  const starts = (name: string) => {
    const key = normalize(name)
    return key.startsWith(query) || (last.length >= 2 && last !== query && key.startsWith(last))
  }
  const resolved = resolvePlace(text, places)
  const placeSlugs = resolved.place ? [resolved.place] : resolved.suggestions
  const placeList = placeSlugs
    .map((slug) => places.find((p) => p.slug === slug)!)
    .filter(Boolean)
    .slice(0, EACH)
    .map((p) => ({
      kind: "place" as const,
      label: p.name_en,
      href: exploreHref({ place: p.slug }),
    }))
  const specialties: Suggestion[] = []
  for (const facet of FACETS)
    for (const option of facets[facet]) {
      const choices =
        option.members.length > 1 || option.members[0]?.id !== option.id
          ? [{ id: option.id, label: option.label, aliases: [] as string[] }, ...option.members]
          : option.members
      for (const choice of choices)
        if ([choice.label, ...(choice.aliases ?? [])].some(starts))
          specialties.push({
            kind: "specialty",
            label: choice.label,
            href: exploreHref({ [facet]: [choice.id] }),
          })
    }
  return [...placeList, ...specialties.slice(0, EACH)]
}
