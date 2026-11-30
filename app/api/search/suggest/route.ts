import { NextResponse, type NextRequest } from "next/server"

import { getFacetOptions } from "@/lib/discovery/facets"
import { collapse, isSearchText, MAX_PLACE, MAX_TEXT, readBox } from "@/lib/discovery/query"
import { searchShops } from "@/lib/discovery/search"
import { suggestNames, type Suggestion } from "@/lib/discovery/suggest"
import { publicDb } from "@/lib/db/pool"
import { withPlaces } from "@/lib/gazetteer"
import { report } from "@/lib/monitoring"

/*
 * Ticket 19: GET /api/search/suggest?q= answers the search box's suggestions: places, specialties, and up to four
 * published shops by the same name search Explore runs (exact, prefix, word start, then similarity: D-056). Public data
 * only, never cached (a suppressed shop leaves at once), and a database failure is a 503 with no suggestion: the box
 * still submits. Geo-expansion ticket 03: `place` (the page's searched place) and `bbox` (its map view) give the search's
 * country, the place's first, so a bare postal code resolves there first.
 */
const answer = (suggestions: Suggestion[], status = 200) =>
  NextResponse.json({ suggestions }, { status, headers: { "cache-control": "no-store" } })

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const text = collapse(params.get("q") ?? "")
  if (text.length < 2 || text.length > MAX_TEXT) return answer([])
  const searched = params.get("place")?.slice(0, MAX_PLACE)
  const view = readBox(params.get("bbox") ?? "")
  try {
    const facets = await getFacetOptions()
    const [names, shops] = await Promise.all([
      withPlaces(publicDb(), (places) => {
        if (view) places.view?.(view)
        const country =
          searched && places.exact(searched).slug ? places.place(searched)?.country : undefined
        return suggestNames(text, places, facets, country ?? places.country)
      }).then((r) => r.value),
      isSearchText(text)
        ? searchShops({ text, radiusKm: null, sort: "relevance", pageSize: 4 }).then((r) => r.shops)
        : [],
    ])
    return answer([
      ...names,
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
      error,
    })
    return answer([], 503)
  }
}
