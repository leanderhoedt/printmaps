import { getSessionCookie } from "better-auth/cookies"
import { NextResponse, type NextRequest } from "next/server"

import { COOKIE_PREFIX } from "@/lib/auth/auth"
import { appAuth } from "@/lib/auth/server"
import { readStaffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { messages } from "@/lib/messages"
import { activeCapability } from "@/lib/capabilities"
import { findPlacePage, hasPublishedShop } from "@/lib/place-pages"
import { ownerAccess } from "@/lib/owners"
import { isClaimableSlug, isPublishedId, listingAt } from "@/lib/shops/listing-status"
import { siteUrl } from "@/lib/site-url"
import { report } from "@/lib/monitoring"

// Profiles are partially prerendered: the static shell streams before the page runs, so the page itself can no longer
// change the HTTP status. The status of /shops/:slug is decided here first (ADR-0007). Anything that is not a published
// listing is rewritten to a path with no route, which Next.js answers with its 404 page and a real 404 status, the same
// for unknown and unpublished slugs (FR-019). Ticket 31: a past slug, or a merged duplicate's, answers 308 to the
// published listing's current one; an archived listing's answers 410 with a page that names no shop.
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  if (path === "/admin" || path.startsWith("/admin/")) return guardAdmin(request)
  if (path.startsWith("/dashboard/shops/")) return guardOwner(request)
  if (path.startsWith("/places/")) return routePlace(request)
  if (path.startsWith("/capabilities/")) return routeCapability(request)
  const [, top, slug = "", sub] = request.nextUrl.pathname.split("/")
  if (top === "shops") return routeShop(request, slug, sub)
  // A report page (ticket 38) names the listing by its id, which a slug change keeps.
  try {
    if (await isPublishedId(slug)) return NextResponse.next()
  } catch (error) {
    // Fail closed: never serve a cached profile whose status could not be checked (FR-048).
    report({
      event: "proxy_check_failed",
      check: "listing status",
      error,
    })
    return unavailable(request)
  }
  return NextResponse.rewrite(new URL("/_listing-not-found", request.url))
}

/**
 * A profile and anything under it, by what its slug is now (ticket 31, FR-019): the published listing's pages (a claim
 * page only while it is unclaimed, ticket 33); a 308 to the current slug, the rest of the path and the query kept; for
 * an archived listing's profile, the 410; anything else the 404 of an unknown slug.
 */
async function routeShop(request: NextRequest, slug: string, sub: string | undefined) {
  try {
    const at = await listingAt(slug)
    if (at?.outcome === "published" && (sub !== "claim" || (await isClaimableSlug(slug)))) {
      // The claim's evidence step is for a signed-in account: with no session at all, a real redirect to its sign-in step,
      // which works without JavaScript (the page's own redirect streams after the page's shell). The page checks again.
      if (
        (request.method === "GET" || request.method === "HEAD") &&
        request.nextUrl.pathname === `/shops/${slug}/claim/evidence` &&
        !getSessionCookie(request.headers, { cookiePrefix: COOKIE_PREFIX })
      )
        return NextResponse.redirect(new URL(`/shops/${slug}/claim/sign-in`, request.url))
      return NextResponse.next()
    }
    if (at?.outcome === "moved" && at.target) {
      const path = request.nextUrl.pathname
      const moved = new URL(
        `/shops/${at.target}${path.slice(`/shops/${slug}`.length)}`,
        request.url,
      )
      moved.search = request.nextUrl.search
      // Not cached: a past slug can come back as a listing's current one (a rename back).
      const response = NextResponse.redirect(moved, 308)
      response.headers.set("cache-control", "no-store")
      return response
    }
    if (at?.outcome === "gone" && sub === undefined) {
      const response = await pageWithStatus(
        request,
        "/no-longer-listed",
        messages.system.goneTitle,
        410,
      )
      response.headers.set("cache-control", "no-store")
      return response
    }
  } catch (error) {
    report({
      event: "proxy_check_failed",
      check: "listing status",
      error,
    })
    return unavailable(request)
  }
  return NextResponse.rewrite(new URL("/_listing-not-found", request.url))
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/**
 * The answer when a status cannot be checked: an outage, never a page that might be wrong. A small page of its own
 * (owner 2026-11-19, section 11: a failed backend shows an accessible error state, not a bare line): the page's
 * language, a heading, what happened and a link to try again; no script, and the system's colours in light and dark
 * (the site's stylesheet is not needed to read it). Still 503, Retry-After, never stored.
 */
const unavailable = (request: NextRequest) => {
  const { system } = messages
  const again = escapeHtml(request.nextUrl.pathname + request.nextUrl.search)
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escapeHtml(system.errorTitle)}</title><style>:root{color-scheme:light dark}body{margin:0 auto;max-width:40rem;padding:4rem 1rem;font:1rem/1.5 system-ui,sans-serif;background:Canvas;color:CanvasText}a{color:LinkText}</style></head><body><main data-system-page="error"><h1>${escapeHtml(system.errorTitle)}</h1><p>${escapeHtml(system.unavailable)}</p><p><a href="${again}">${escapeHtml(system.errorAction)}</a></p></main></body></html>`
  return new NextResponse(body, {
    status: 503,
    headers: {
      "retry-after": "60",
      "cache-control": "no-store",
      "content-type": "text/html; charset=utf-8",
    },
  })
}

/** Ticket 41 (FR-039): a capability page exists only for an active process or finishing; anything else is the 404. */
async function routeCapability(request: NextRequest) {
  const [, , slug = ""] = request.nextUrl.pathname.split("/")
  try {
    if (await activeCapability(slug)) return NextResponse.next()
  } catch (error) {
    report({
      event: "proxy_check_failed",
      check: "capability",
      error,
    })
    return unavailable(request)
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
  const [, , country = "", city = "", ...rest] = request.nextUrl.pathname.split("/")
  try {
    const place = await findPlacePage(country, city)
    if (place && (await hasPublishedShop(place.slug))) {
      if (place.canonical) return NextResponse.next()
      // The rest of the path is kept: an alias's preview image redirects to the place's (ticket 42).
      const sub = rest.length ? `/${rest.join("/")}` : ""
      const canonical = new URL(`/places/${place.country}/${place.slug}${sub}`, request.url)
      canonical.search = request.nextUrl.search
      return NextResponse.redirect(canonical, 308)
    }
  } catch (error) {
    report({
      event: "proxy_check_failed",
      check: "place",
      error,
    })
    return unavailable(request)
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
  if (access.status === "unavailable") return unavailable(request)
  // Ticket 59: access requests are an admin's alone (FR-052.6): to an editor they are a missing page too.
  const adminOnly = path === "/admin/privacy" || path.startsWith("/admin/privacy/")
  if (
    access.status === "signed_out" ||
    access.status === "no_role" ||
    (adminOnly && access.status === "allowed" && !access.roles.includes("admin"))
  )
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
  else response = await pageWithStatus(request, REFUSAL, messages.admin.mfaRequiredTitle, 403)
  response.headers.set("cache-control", "private, no-store")
  response.headers.set("x-robots-tag", "noindex, nofollow")
  return response
}

const REFUSAL = "/admin/forbidden"

/**
 * Ticket 48 (FR-026, scenario 5): a listing's owner pages, and any action posted to them, are for an account that
 * manages the listing. Signed out, sign in and come back; signed in without managing it (or an unknown id), 403 before
 * anything runs; the membership cannot be read, 503. Pages and actions check again, and the database for every call.
 */
async function guardOwner(request: NextRequest) {
  const path = request.nextUrl.pathname
  const [, , , shop = ""] = path.split("/")
  const access = await ownerAccess(appAuth(), appDb(), request.headers, shop)
  if (access === "unavailable") return unavailable(request)
  let response: NextResponse
  if (access === "signed_out") {
    const login = new URL("/login", request.url)
    login.searchParams.set("next", path)
    response = NextResponse.redirect(login)
  } else if (access === "owner") response = NextResponse.next()
  else
    response = await pageWithStatus(
      request,
      "/dashboard/forbidden",
      messages.owner.forbiddenTitle,
      403,
    )
  response.headers.set("cache-control", "private, no-store")
  response.headers.set("x-robots-tag", "noindex, nofollow")
  return response
}

/**
 * A page answered with another status: the 403 refusals, and the 410 of a closed listing (ticket 31). Next.js streams
 * the page shell before a page could set a status, and ignores a status on a rewrite, so Proxy fetches the page itself,
 * from the configured site origin only (never one a Host header names), and answers with its HTML and the status. If
 * that fails, the status in plain text with the page's title.
 */
async function pageWithStatus(
  request: NextRequest,
  page: string,
  title: string,
  status: 403 | 410,
) {
  const plain = () =>
    new NextResponse(title, {
      status,
      headers: { "content-type": "text/plain; charset=utf-8" },
    })
  try {
    const answer = await fetch(new URL(page, siteUrl()), {
      headers: { cookie: request.headers.get("cookie") ?? "" },
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    })
    if (answer.status !== 200) return plain()
    return new NextResponse(answer.body, {
      status,
      headers: { "content-type": answer.headers.get("content-type") ?? "text/html; charset=utf-8" },
    })
  } catch {
    return plain()
  }
}

// Every path under a listing, so a later sub-route (share card, Open Graph image) cannot skip the check; an owner's
// listing pages; and the admin area. Sessions need no refresh here: Better Auth reads them from the database on every check.
export const config = {
  matcher: [
    "/shops/:slug/:path*",
    "/places/:country/:city/:path*",
    "/capabilities/:slug/:path*",
    "/report/:id/:path*",
    "/dashboard/shops/:id/:path*",
    "/admin",
    "/admin/:path*",
  ],
}
