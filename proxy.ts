import { NextResponse, type NextRequest } from "next/server"

import { appAuth } from "@/lib/auth/server"
import { readStaffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { messages } from "@/lib/messages"
import { activeCapability } from "@/lib/capabilities"
import { findPlacePage, hasPublishedShop } from "@/lib/place-pages"
import { isClaimableSlug, isPublishedId, isPublishedSlug } from "@/lib/shops/listing-status"
import { siteUrl } from "@/lib/site-url"

// Profiles are partially prerendered: the static shell streams before the page runs, so the page itself can no longer
// change the HTTP status. The status of /shops/:slug is decided here first (ADR-0007). Anything that is not a published
// listing is rewritten to a path with no route, which Next.js answers with its 404 page and a real 404 status, the same
// for unknown and unpublished slugs (FR-019). Ticket 31 adds 308 (slug history) and 410 (archived) here.
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  if (path === "/admin" || path.startsWith("/admin/")) return guardAdmin(request)
  if (path.startsWith("/places/")) return routePlace(request)
  if (path.startsWith("/capabilities/")) return routeCapability(request)
  const [, top, slug = "", sub] = request.nextUrl.pathname.split("/")
  // A claim page (ticket 33) exists only while the listing is unclaimed; a report page (ticket 38) names the listing
  // by its id, which a slug change keeps.
  const check =
    top === "report" ? isPublishedId : sub === "claim" ? isClaimableSlug : isPublishedSlug
  try {
    if (await check(slug)) return NextResponse.next()
  } catch (error) {
    // Fail closed: never serve a cached profile whose status could not be checked (FR-048).
    console.error("Listing status check failed", error instanceof Error ? error.message : error)
    return unavailable()
  }
  return NextResponse.rewrite(new URL("/_listing-not-found", request.url))
}

/** The answer when a status cannot be checked: an outage, never a page that might be wrong. */
const unavailable = () =>
  new NextResponse(messages.system.unavailable, {
    status: 503,
    headers: {
      "retry-after": "60",
      "cache-control": "no-store",
      "content-type": "text/plain; charset=utf-8",
    },
  })

/** Ticket 41 (FR-039): a capability page exists only for an active process or finishing; anything else is the 404. */
async function routeCapability(request: NextRequest) {
  const [, , slug = ""] = request.nextUrl.pathname.split("/")
  try {
    if (await activeCapability(slug)) return NextResponse.next()
  } catch (error) {
    console.error("Capability check failed", error instanceof Error ? error.message : error)
    return unavailable()
  }
  return NextResponse.rewrite(new URL("/_listing-not-found", request.url))
}

/**
 * Ticket 40 (FR-039, FR-054): the status of a place page and anything under it, decided here for the same reason. A
 * place with published shops answers under its canonical path; another name of it (or an upper-case country) redirects
 * there with a 308, the query kept; an unknown or ambiguous name, or a place with no published shop, gets the same 404
 * as a missing page.
 */
async function routePlace(request: NextRequest) {
  const [, , country = "", city = ""] = request.nextUrl.pathname.split("/")
  try {
    const place = await findPlacePage(country, city)
    if (place && (await hasPublishedShop(place.slug))) {
      if (place.canonical) return NextResponse.next()
      const canonical = new URL(`/places/${place.country}/${place.slug}`, request.url)
      canonical.search = request.nextUrl.search
      return NextResponse.redirect(canonical, 308)
    }
  } catch (error) {
    console.error("Place check failed", error instanceof Error ? error.message : error)
    return unavailable()
  }
  return NextResponse.rewrite(new URL("/_listing-not-found", request.url))
}

/**
 * Tickets 16 and 84 (FR-053.3–5, D-043, D-046): the status of every /admin page is decided here, before the page
 * streams. Anyone without an editor or admin role gets the same 404 as a missing page (docs/03); an editor or admin
 * without a registered factor entered in this session reaches only /admin/mfa (and the refusal page) and gets 403
 * elsewhere; past the 12-hour admin session the session is ended and the person signs in again. When the session or the
 * staff tables cannot be read, the answer is 503 (D-046): an outage, not a missing page, for staff and for monitoring.
 * Roles live in the database, so during an outage any request with a session gets the 503, as every profile does; a
 * request without one keeps the 404 (documented residual, D-046). Pages and actions check again.
 */
async function guardAdmin(request: NextRequest) {
  const path = request.nextUrl.pathname
  const { access } = await readStaffSession(appAuth(), appDb(), request.headers)
  if (access.status === "unavailable")
    return new NextResponse(messages.system.unavailable, {
      status: 503,
      headers: {
        "retry-after": "60",
        "cache-control": "no-store",
        "content-type": "text/plain; charset=utf-8",
      },
    })
  if (access.status === "signed_out" || access.status === "no_role")
    // Exactly what a missing page answers, without the admin headers below (docs/03).
    return NextResponse.rewrite(new URL("/_admin-not-found", request.url))
  let response: NextResponse
  if (access.status === "expired") {
    // End the session in the database and clear its cookie, then sign in again.
    const { headers } = await appAuth().api.signOut({
      headers: request.headers,
      returnHeaders: true,
    })
    response = NextResponse.redirect(new URL("/login", request.url))
    for (const cookie of headers.getSetCookie()) response.headers.append("set-cookie", cookie)
  } else if (access.status === "allowed" || path === "/admin/mfa" || path === REFUSAL)
    response = NextResponse.next()
  else response = await refusal(request)
  response.headers.set("cache-control", "private, no-store")
  response.headers.set("x-robots-tag", "noindex, nofollow")
  return response
}

const REFUSAL = "/admin/forbidden"

/**
 * The 403 answer. Next.js streams the page shell before a page could set a status, and ignores a status on a rewrite,
 * so Proxy fetches the refusal page itself, from the configured site origin only (never one a Host header names), and
 * answers with its HTML and 403. If that fails, a plain 403.
 */
async function refusal(request: NextRequest) {
  const plain = () =>
    new NextResponse(messages.admin.mfaRequiredTitle, {
      status: 403,
      headers: { "content-type": "text/plain; charset=utf-8" },
    })
  try {
    const page = await fetch(new URL(REFUSAL, siteUrl()), {
      headers: { cookie: request.headers.get("cookie") ?? "" },
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    })
    if (page.status !== 200) return plain()
    return new NextResponse(page.body, {
      status: 403,
      headers: { "content-type": page.headers.get("content-type") ?? "text/html; charset=utf-8" },
    })
  } catch {
    return plain()
  }
}

// Every path under a listing, so a later sub-route (share card, Open Graph image) cannot skip the check; and the admin
// area. Sessions need no refresh here: Better Auth reads them from the database on every check.
export const config = {
  matcher: [
    "/shops/:slug/:path*",
    "/places/:country/:city/:path*",
    "/capabilities/:slug/:path*",
    "/report/:id/:path*",
    "/admin",
    "/admin/:path*",
  ],
}
