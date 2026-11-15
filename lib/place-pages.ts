import "server-only"

import { readdir } from "node:fs/promises"
import { join } from "node:path"

import { publicDb } from "@/lib/db/pool"
import { searchShops } from "@/lib/discovery/search"
import { placeIndexable, placeIntro } from "@/lib/place-intros"
import { normalize, placeNames, placePath, type PlaceNames } from "@/lib/places"

/**
 * The place a /places/<country>/<city> path names (ticket 40, FR-039, FR-054): by its canonical slug (the English
 * exonym), or by any other name or alias of a place in that country, which the page redirects to the slug with a 308.
 */
export type PlaceMatch = { slug: string; country: string; name: string; canonical: boolean }

export async function findPlacePage(country: string, city: string): Promise<PlaceMatch | null> {
  const code = country.toLowerCase()
  if (!/^[a-z]{2}$/.test(code) || city.length > 80) return null
  const { rows } = await publicDb().query<PlaceNames & { country: string }>(
    `select slug, country, name_en, name_nl, name_fr, name_de, aliases, postal_codes
     from public.places where lower(country) = $1 order by slug`,
    [code],
  )
  // The slug itself, or else the one place that has this name: an ambiguous name never picks a place (FR-054.2,
  // GAZETTEER "Ambiguous names"), so it answers 404 rather than a permanent redirect to either.
  const exact = rows.find((p) => p.slug === city)
  const named = rows.filter((p) => placeNames(p).includes(normalizeName(city)))
  const place = exact ?? (named.length === 1 ? named[0] : undefined)
  return place
    ? {
        slug: place.slug,
        country: code,
        name: place.name_en,
        canonical: Boolean(exact) && code === country,
      }
    : null
}

/** A place page's list: its own published shops, ranked as Explore ranks them. Its preview counts the same (ticket 42). */
export const placeShops = (slug: string) =>
  searchShops({ place: slug, radiusKm: 0, sort: "relevance", pageSize: 50 })

/** A path segment as a name: "gent", "sint-niklaas", "li%C3%A8ge" → "gent", "sint niklaas", "liege". */
const normalizeName = (segment: string) => {
  try {
    return normalize(decodeURIComponent(segment))
  } catch {
    return normalize(segment) // a malformed escape is just text that matches no place
  }
}

/** Whether a place has a published shop: a place page without one is a 404 (proxy.ts). */
export async function hasPublishedShop(slug: string): Promise<boolean> {
  const { rows } = await publicDb().query(
    "select 1 from public.public_shops where place_slug = $1 limit 1",
    [slug],
  )
  return rows.length > 0
}

/** The published shops per place slug, for the sitemap's eligible places (uncached, like every list). */
export async function publishedCountsByPlace(): Promise<Map<string, number>> {
  const { rows } = await publicDb().query<{ place_slug: string; shops: number }>(
    "select place_slug, count(*)::int as shops from public.public_shops group by place_slug",
  )
  return new Map(rows.map((r) => [r.place_slug, r.shops]))
}

/** The place pages that are for search engines now (ticket 40): an approved intro and enough published shops. */
export async function indexablePlacePaths(): Promise<string[]> {
  const root = join(process.cwd(), "content/places")
  const countries = (await readdir(root, { withFileTypes: true })).filter((d) => d.isDirectory())
  const counts = await publishedCountsByPlace()
  const paths: string[] = []
  for (const country of countries)
    for (const file of await readdir(join(root, country.name))) {
      if (!file.endsWith(".md")) continue
      const slug = file.slice(0, -3)
      if (!placeIndexable(await placeIntro(country.name, slug), counts.get(slug) ?? 0)) continue
      // Only a place of that country under its canonical slug: a misfiled intro never lists a 404.
      if ((await findPlacePage(country.name, slug))?.canonical)
        paths.push(placePath(country.name, slug))
    }
  return paths.sort()
}
