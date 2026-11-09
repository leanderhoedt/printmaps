import { NextResponse, type NextRequest } from "next/server"

import { getFacetOptions } from "@/lib/discovery/facets"
import { isSearchText, MAX_TEXT } from "@/lib/discovery/query"
import { getGazetteer, searchShops } from "@/lib/discovery/search"
import { suggestNames, type Suggestion } from "@/lib/discovery/suggest"

/*
 * Ticket 19: GET /api/search/suggest?q= answers the search box's suggestions: places, specialties, and up to four
 * published shops by the same name search Explore runs (exact, prefix, word start, then similarity: D-056). Public data
 * only, never cached (a suppressed shop leaves at once), and a database failure is an empty answer: the box still
 * submits.
 */
const answer = (suggestions: Suggestion[]) =>
  NextResponse.json({ suggestions }, { headers: { "cache-control": "no-store" } })

export async function GET(request: NextRequest) {
  const text = (request.nextUrl.searchParams.get("q") ?? "").trim().replace(/\s+/g, " ")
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
    console.error("Search suggestions failed", error instanceof Error ? error.message : error)
    return answer([])
  }
}
