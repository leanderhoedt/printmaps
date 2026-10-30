import { NextResponse, type NextRequest } from "next/server"

import { isPublishedSlug } from "@/lib/shops/listing-status"

// Profiles are partially prerendered: the static shell streams before the page runs, so the page itself can no longer
// change the HTTP status. The status of /shops/:slug is decided here first (ADR-0007). Anything that is not a published
// listing is rewritten to a path with no route, which Next.js answers with its 404 page and a real 404 status, the same
// for unknown and unpublished slugs (FR-019). Ticket 31 adds 308 (slug history) and 410 (archived) here.
export async function proxy(request: NextRequest) {
  const slug = request.nextUrl.pathname.split("/")[2] ?? ""
  try {
    if (await isPublishedSlug(slug)) return NextResponse.next()
  } catch (error) {
    // Fail closed: never serve a cached profile whose status could not be checked (FR-048).
    console.error("Listing status check failed", error instanceof Error ? error.message : error)
    return new NextResponse(
      "Print Shop Atlas is temporarily unavailable. Please try again in a minute.",
      {
        status: 503,
        headers: {
          "retry-after": "60",
          "cache-control": "no-store",
          "content-type": "text/plain; charset=utf-8",
        },
      },
    )
  }
  return NextResponse.rewrite(new URL("/_listing-not-found", request.url))
}

// Every path under a listing, so a later sub-route (share card, Open Graph image) cannot skip the check.
export const config = { matcher: "/shops/:slug/:path*" }
