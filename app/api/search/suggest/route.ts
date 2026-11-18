import { NextResponse, type NextRequest } from "next/server"

import { getFacetOptions } from "@/lib/discovery/facets"
import { collapse, isSearchText, MAX_TEXT } from "@/lib/discovery/query"
import { getGazetteer, searchShops } from "@/lib/discovery/search"
import { suggestNames, type Suggestion } from "@/lib/discovery/suggest"
import { report } from "@/lib/monitoring"

/*
 * Ticket 19: GET /api/search/suggest?q= answers the search box's suggestions: places, specialties, and up to four
 * published shops by the same name search Explore runs (exact, prefix, word start, then similarity: D-056). Public data
 * only, never cached (a suppressed shop leaves at once), and a database failure is a 503 with no suggestion: the box
 * still submits.
 */
const answer = (suggestions: Suggestion[], status = 200) =>
  NextResponse.json({ suggestions }, { status, headers: { "cache-control": "no-store" } })

export async function GET(request: NextRequest) {
  const text = collapse(request.nextUrl.searchParams.get("q") ?? "")
  if (text.length < 2 || text.length > MAX_TEXT) return answer([])
  try {
    const [places, facets] = await Promise.all([getGazetteer(), getFacetOptions()])
    const shops = isSearchText(text)
      ? (await searchShops({ text, radiusKm: null, sort: "relevance", pageSize: 4 })).shops
      : []
    return answer([
      ...suggestNames(text, places, facets),
      ...shops.map((shop) => ({
        kind: "shop" as const,
        label: shop.place ? `${shop.name}, ${shop.place}` : shop.name,
        href: `/shops/${shop.slug}`,
      })),
    ])
  } catch (error) {
    report({
      event: "search_failed",
      route: "suggest",
      detail: error instanceof Error ? error.message : String(error),
    })
    return answer([], 503)
  }
}
