import { NextResponse, type NextRequest } from "next/server"

import {
  decodeCursor,
  DEFAULT_SCOPE,
  encodeCursor,
  findPlace,
  PAGE_SIZE,
  SORTS,
  type Box,
  type Search,
  type Sort,
} from "@/lib/discovery/query"
import { getGazetteer, searchShops, type ShopResult } from "@/lib/discovery/search"
import { safeExternalUrl } from "@/lib/external-link"

/*
 * Ticket 15 (FR-046, docs/03 "Search semantics / API", TEST-SEAMS S1): the public search API, the same search as the
 * Explore list and map (lib/discovery). GET /api/shops with
 *   place     a gazetteer slug, place name or postal code (≤ 100 characters)
 *   radiusKm  1–60, or "all"; with a place only; default 15, as on Explore (D-045). Compares the ranking distance.
 *   sort      relevance (default) · distance (needs a place) · name
 *   bbox      west,south,east,north in degrees, longitude first; at most 25 square degrees
 *   pageSize  1–50, default 50
 *   cursor    the previous response's nextCursor
 * Anything else, a repeated parameter or a value out of range is a 400 that names the parameter and says what it
 * takes, and nothing about the server. The answer holds published listings only, with public fields only: no stored
 * point ever (ADR-0005); a marker is the public point the map draws. Not cached: a suppressed listing leaves at once
 * (FR-048) until ticket 25 adds tags to invalidate.
 */
const MAX_PLACE = 100
const MAX_RADIUS_KM = 60
const MAX_BOX_DEG2 = 25
const NUMBER = /^-?\d{1,3}(\.\d{1,12})?$/ // plain decimal degrees: no exponent, hex or padding

type Issue = { param: string; message: string; suggestions?: string[] }
const HELP: Record<string, string> = {
  place: `place takes a Belgian place name, postal code or slug of at most ${MAX_PLACE} characters.`,
  radiusKm: `radiusKm takes a whole number of kilometres from 1 to ${MAX_RADIUS_KM}, or "all", with a place.`,
  sort: 'sort takes "relevance", "distance" (with a place) or "name".',
  bbox: `bbox takes west,south,east,north in degrees, longitude first, covering at most ${MAX_BOX_DEG2} square degrees.`,
  pageSize: `pageSize takes a whole number from 1 to ${PAGE_SIZE}.`,
  cursor: "cursor takes the nextCursor of a previous answer with the same sort.",
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store", ...headers } })
const invalid = (issues: Issue[]) => json({ error: "invalid_request", issues }, 400)

function readBox(text: string): Box | null {
  const parts = text.split(",")
  if (parts.length !== 4 || !parts.every((p) => NUMBER.test(p))) return null
  const [west, south, east, north] = parts.map(Number) as Box
  const inRange =
    west >= -180 && east <= 180 && south >= -90 && north <= 90 && west < east && south < north
  return inRange && (east - west) * (north - south) <= MAX_BOX_DEG2
    ? [west, south, east, north]
    : null
}

export async function GET(request: NextRequest) {
  const params = new Map<string, string>()
  const issues: Issue[] = []
  for (const [key, value] of request.nextUrl.searchParams) {
    if (!(key in HELP))
      issues.push({ param: key.slice(0, 40), message: "This parameter is not supported." })
    else if (params.has(key)) issues.push({ param: key, message: `Give ${key} once. ${HELP[key]}` })
    else params.set(key, value)
  }
  const bad = (param: string) => issues.push({ param, message: HELP[param]! })

  const raw = params.get("place")?.trim()
  let place: string | undefined
  if (raw !== undefined) {
    if (!raw || raw.length > MAX_PLACE) bad("place")
    else {
      const found = findPlace(raw, await getGazetteer())
      if (found.place) place = found.place
      else
        issues.push({
          param: "place",
          message: found.suggestions.length
            ? "No single place has this name; use one of the suggested slugs."
            : "No Belgian place has this name or postal code.",
          ...(found.suggestions.length ? { suggestions: found.suggestions.slice(0, 5) } : {}),
        })
    }
  }

  const radius = params.get("radiusKm")
  let km: number | null = DEFAULT_SCOPE
  if (radius !== undefined) {
    if (radius === "all") km = null
    else if (/^\d{1,2}$/.test(radius) && +radius >= 1 && +radius <= MAX_RADIUS_KM) km = +radius
    else bad("radiusKm")
    if (raw === undefined) bad("radiusKm")
  }

  const sortText = params.get("sort") ?? "relevance"
  const sort = SORTS.find((s) => s === sortText) as Sort | undefined
  if (!sort || (sort === "distance" && raw === undefined)) bad("sort")

  const boxText = params.get("bbox")
  const bbox = boxText === undefined ? undefined : readBox(boxText)
  if (bbox === null) bad("bbox")

  const sizeText = params.get("pageSize")
  const pageSize = sizeText === undefined ? PAGE_SIZE : Number(sizeText)
  if (
    sizeText !== undefined &&
    !(/^\d{1,2}$/.test(sizeText) && pageSize >= 1 && pageSize <= PAGE_SIZE)
  )
    bad("pageSize")

  const cursorText = params.get("cursor")
  const cursor = cursorText === undefined ? undefined : decodeCursor(cursorText)
  if (cursor === null || (cursor && cursor.by !== (sort === "name" ? "name" : "distance")))
    bad("cursor")

  if (issues.length) return invalid(issues)

  const search: Search = {
    place,
    km: place ? km : null,
    sort: sort!,
    pageSize,
    cursor: cursor ?? undefined,
    bbox: bbox ?? undefined,
  }
  try {
    const { shops, total, next } = await searchShops(search)
    return json({
      items: shops.map(publicItem),
      total,
      nextCursor: next ? encodeCursor(next) : null,
      place: place ?? null,
      radiusKm: place ? km : null,
    })
  } catch (error) {
    console.error("Shop API search failed", error instanceof Error ? error.message : error)
    return json({ error: "unavailable" }, 503, { "retry-after": "60" })
  }
}

/** What one listing shows through the API: the card's public fields, never more. */
function publicItem(shop: ShopResult) {
  return {
    id: shop.id,
    slug: shop.slug,
    url: `/shops/${shop.slug}`,
    name: shop.name,
    place: shop.place,
    postalCode: shop.postalCode,
    precision: shop.precision,
    distanceKm: shop.distanceKm,
    marker: shop.marker,
    website: safeExternalUrl(shop.website),
    isDemo: shop.isDemo,
  }
}
