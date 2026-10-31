import { NextResponse, type NextRequest } from "next/server"

import { sessionClient } from "@/lib/auth/server"
import { readStaffSession } from "@/lib/auth/staff"
import { messages } from "@/lib/messages"
import { isPublishedSlug } from "@/lib/shops/listing-status"
import { siteUrl } from "@/lib/site-url"

// Profiles are partially prerendered: the static shell streams before the page runs, so the page itself can no longer
// change the HTTP status. The status of /shops/:slug is decided here first (ADR-0007). Anything that is not a published
// listing is rewritten to a path with no route, which Next.js answers with its 404 page and a real 404 status, the same
// for unknown and unpublished slugs (FR-019). Ticket 31 adds 308 (slug history) and 410 (archived) here.
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  if (path === "/admin" || path.startsWith("/admin/")) return guardAdmin(request)
  if (!path.startsWith("/shops/")) return refreshSession(request)
  const slug = request.nextUrl.pathname.split("/")[2] ?? ""
  try {
    if (await isPublishedSlug(slug)) return NextResponse.next()
  } catch (error) {
    // Fail closed: never serve a cached profile whose status could not be checked (FR-048).
    console.error("Listing status check failed", error instanceof Error ? error.message : error)
    return new NextResponse(messages.system.unavailable, {
      status: 503,
      headers: {
        "retry-after": "60",
        "cache-control": "no-store",
        "content-type": "text/plain; charset=utf-8",
      },
    })
  }
  return NextResponse.rewrite(new URL("/_listing-not-found", request.url))
}

/**
 * Ticket 07: on the routes that read the owner session, the session is refreshed here and the new cookies are written
 * to the request and the response, because a Server Component cannot write cookies. This is not an authorisation
 * check: the page and every action verify the user themselves (D-034).
 */
function sessionFor(request: NextRequest) {
  let response = NextResponse.next({ request })
  const supabase = sessionClient({
    getAll: () => request.cookies.getAll(),
    setAll: (list, headers) => {
      for (const { name, value } of list) request.cookies.set(name, value)
      response = NextResponse.next({ request })
      for (const { name, value, options } of list) response.cookies.set(name, value, options)
      // No shared cache may keep a response that carries a session (Cache-Control: private, no-store, …).
      for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
    },
  })
  return { supabase, response: () => response }
}

async function refreshSession(request: NextRequest) {
  const session = sessionFor(request)
  await session.supabase.auth.getUser()
  return session.response()
}

/**
 * Ticket 16 (FR-053.3–5, D-043): the status of every /admin page is decided here, before the page streams. An editor or
 * admin without a registered, entered second factor reaches only /admin/mfa (and the refusal page, which says so) and
 * gets 403 elsewhere; past the 12-hour admin session they are signed out and sent to sign in again. Everyone else gets
 * the same 404 as a missing page, so the admin area is never revealed (docs/03). Pages and actions check again.
 */
async function guardAdmin(request: NextRequest) {
  const path = request.nextUrl.pathname
  const session = sessionFor(request)
  const { access } = await readStaffSession(session.supabase)
  if (access.status === "signed_out" || access.status === "no_role")
    // Exactly what a missing page answers, without the admin headers below (docs/03).
    return withSession(session, NextResponse.rewrite(new URL("/_admin-not-found", request.url)))
  let response: NextResponse
  if (access.status === "expired") {
    await session.supabase.auth.signOut({ scope: "local" })
    response = NextResponse.redirect(new URL("/login", request.url))
  } else if (access.status === "allowed" || path === "/admin/mfa" || path === REFUSAL)
    response = session.response()
  else response = await refusal(request)
  response = withSession(session, response)
  response.headers.set("cache-control", "private, no-store")
  response.headers.set("x-robots-tag", "noindex, nofollow")
  return response
}

/** The refreshed (or cleared) session cookies travel with whatever answer this is. */
function withSession(session: ReturnType<typeof sessionFor>, response: NextResponse) {
  const refreshed = session.response()
  if (response !== refreshed)
    for (const cookie of refreshed.cookies.getAll()) response.cookies.set(cookie)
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
      headers: { cookie: request.cookies.toString() },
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

// Every path under a listing, so a later sub-route (share card, Open Graph image) cannot skip the check; the routes that
// read the owner session; and the admin area.
export const config = { matcher: ["/shops/:slug/:path*", "/login", "/admin", "/admin/:path*"] }
