import { NextResponse, type NextRequest } from "next/server"

import { sessionClient } from "@/lib/auth/server"
import { messages } from "@/lib/messages"
import { isPublishedSlug } from "@/lib/shops/listing-status"

// Profiles are partially prerendered: the static shell streams before the page runs, so the page itself can no longer
// change the HTTP status. The status of /shops/:slug is decided here first (ADR-0007). Anything that is not a published
// listing is rewritten to a path with no route, which Next.js answers with its 404 page and a real 404 status, the same
// for unknown and unpublished slugs (FR-019). Ticket 31 adds 308 (slug history) and 410 (archived) here.
export async function proxy(request: NextRequest) {
  if (!request.nextUrl.pathname.startsWith("/shops/")) return refreshSession(request)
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
async function refreshSession(request: NextRequest) {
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
  await supabase.auth.getUser()
  return response
}

// Every path under a listing, so a later sub-route (share card, Open Graph image) cannot skip the check; and the
// routes that read the owner session.
export const config = { matcher: ["/shops/:slug/:path*", "/login"] }
