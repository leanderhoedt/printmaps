import "server-only"

import { readdir } from "node:fs/promises"
import { join } from "node:path"

import { publicDb } from "@/lib/db/pool"
import { placeIndexable, placeIntro } from "@/lib/place-intros"
import { placePath, placeWhere } from "@/lib/places"

/**
 * The place a /places/<country>/<city> path names (ticket 40, FR-039, FR-054): by its canonical slug (the English
 * exonym), or by any other name or alias of a place in that country, which the page redirects to the slug with a 308.
 */
export type PlaceMatch = {
  slug: string
  country: string
  /** Its English name, with its region (or country) when another place has that name: "Paris, Texas" (ticket 03). */
  name: string
  /** Its region and country ("Texas, United States"): what tells same-named places apart (ticket 03). */
  where: string
  canonical: boolean
}

export async function findPlacePage(country: string, city: string): Promise<PlaceMatch | null> {
  const code = country.toLowerCase()
  if (!/^[a-z]{2}$/.test(code) || city.length > 80) return null
  // One lookup in that country (lookup_places, migrations 0050 and 0051): the segment as a slug, decoded as a name.
  const name = decodeName(city)
  const { rows } = await publicDb().query<{
    input: string
    slug: string
    name_en: string
    region: string | null
    country_name: string
    match: string
    shared: boolean
  }>(
    // `shared`: another place has this English name among its names (place_names, by its key).
    `select l.input, l.slug, l.name_en, l.region, l.country_name, l.match,
            (select count(*) > 1 from public.place_names n where n.key = public.place_key(l.name_en)) as shared
     from public.lookup_places($1, country_code => $2) l`,
    [[city, name], code.toUpperCase()],
  )
  // The slug itself, or else the one place that has this name: an ambiguous name never picks a place (FR-054.2,
  // GAZETTEER "Ambiguous names"), so it answers 404 rather than a permanent redirect to either. A postal code or the
  // start of a name is no place's name.
  const exact = rows.find((p) => p.match === "slug" && p.input === city)
  const named = rows.filter((p) => p.match === "name" && p.input === name)
  const place = exact ?? (named.length === 1 ? named[0] : undefined)
  return place
    ? {
        slug: place.slug,
        country: code,
        name: place.shared
          ? `${place.name_en}, ${place.region ?? place.country_name}`
          : place.name_en,
        where: placeWhere(place),
        canonical: Boolean(exact) && code === country,
      }
    : null
}

/** A path segment as a name: "li%C3%A8ge" → "liège"; a malformed escape is just text that matches no place. */
const decodeName = (segment: string) => {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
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
