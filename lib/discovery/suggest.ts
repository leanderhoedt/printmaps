import { normalize, resolvePlace, type PlaceNames } from "@/lib/places"

import {
  exploreHref,
  FACETS,
  filterIds,
  readSearch,
  type DiscoveryQuery,
  type Facet,
  type FacetOptions,
} from "./query"

/*
 * Ticket 19 (COMPONENT-STATES §2 search suggestions): what the search box suggests while typing, each with its kind and
 * the link it opens. Places and specialties come from the gazetteer and the active taxonomy (labels and reviewed
 * aliases, by the start of a word); shops from the server's name search. A suggestion is a link to a search the box
 * could also reach, never a new kind of result, and implies nothing about a shop. When the words before the last read
 * as a place or specialties ("Gent dig"), the last word's suggestions keep them ("Digital, Ghent").
 */
export type Suggestion = { kind: "place" | "specialty" | "shop"; label: string; href: string }

const EACH = 4

/** Places and specialties whose names start with the text, or with its last word after a read place or specialty. */
export function suggestNames(
  text: string,
  places: PlaceNames[],
  facets: FacetOptions,
): Suggestion[] {
  if (normalize(text).length < 2) return []
  const words = text.trim().split(/\s+/)
  const before = readSearch(words.slice(0, -1).join(" "), places, facets)
  const context: DiscoveryQuery | undefined =
    !before.text && (before.place || Object.keys(before.terms).length)
      ? { place: before.place, ...before.terms }
      : undefined
  const labelOf = (facet: Facet, id: string) =>
    filterIds(facets, facet).find((o) => o.id === id)?.label
  const contextLabels = context
    ? [
        ...FACETS.flatMap((f) => (context[f] ?? []).map((id) => labelOf(f, id))),
        places.find((p) => p.slug === context.place)?.name_en,
      ].filter(Boolean)
    : []
  const tries: { query: string; within?: DiscoveryQuery }[] = [{ query: text }]
  if (context && normalize(words.at(-1)!).length >= 2)
    tries.push({ query: words.at(-1)!, within: context })

  const found = new Map<string, Suggestion>()
  const add = (
    kind: Suggestion["kind"],
    label: string,
    query: DiscoveryQuery,
    within?: DiscoveryQuery,
  ) => {
    const href = exploreHref({ ...within, ...query })
    if (!found.has(href))
      found.set(href, { kind, label: within ? [label, ...contextLabels].join(", ") : label, href })
  }
  for (const { query, within } of tries) {
    if (within?.place) continue // a place is already read: only specialties join it
    const resolved = resolvePlace(query, places)
    for (const slug of (resolved.place ? [resolved.place] : resolved.suggestions).slice(0, EACH)) {
      const place = places.find((p) => p.slug === slug)
      if (place) add("place", place.name_en, { place: slug }, within)
    }
  }
  for (const { query, within } of tries) {
    const key = normalize(query)
    const starts = (name: string) => normalize(name).startsWith(key)
    for (const facet of FACETS)
      for (const option of facets[facet]) {
        const choices =
          option.members.length > 1 || option.members[0]?.id !== option.id
            ? [{ id: option.id, label: option.label, aliases: [] as string[] }, ...option.members]
            : option.members
        for (const choice of choices)
          if (
            [choice.label, ...(choice.aliases ?? [])].some(starts) &&
            !within?.[facet]?.includes(choice.id)
          )
            add(
              "specialty",
              choice.label,
              { [facet]: [...(within?.[facet] ?? []), choice.id] },
              within,
            )
      }
  }
  const all = [...found.values()]
  return (["place", "specialty"] as const).flatMap((kind) =>
    all.filter((s) => s.kind === kind).slice(0, EACH),
  )
}
