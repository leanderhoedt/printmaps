import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"

import { staffSession } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { exportFileName, exportPersonalData } from "@/lib/privacy-export"
import { siteUrl } from "@/lib/site-url"

/*
 * Ticket 59 (FR-052.6): POST /admin/privacy/export downloads the personal data linked to one address, for an admin.
 * Proxy answers 404 or 403 first; this checks again, and the database a third time (admins only). Only a same-origin
 * form post is taken, so another site cannot make an admin's browser start an export. Never cached.
 */
const noStore = { "cache-control": "no-store" }
const back = (error: string) =>
  NextResponse.redirect(new URL(`/admin/privacy?error=${error}`, siteUrl()), { status: 303 })

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== siteUrl().origin)
    return new NextResponse(null, { status: 403, headers: noStore })
  const { access, user, sessionToken } = await staffSession()
  // A failing staff check is an outage, not a missing page (D-046).
  if (access.status === "unavailable")
    return new NextResponse(null, { status: 503, headers: { ...noStore, "retry-after": "60" } })
  if (access.status !== "allowed" || !user || !sessionToken || !access.roles.includes("admin"))
    return new NextResponse(null, { status: 404, headers: noStore })
  const form = await request.formData().catch(() => null)
  const address = z
    .email()
    .max(254)
    .safeParse(String(form?.get("email") ?? "").trim())
  if (!address.success) return back("invalid")
  const answer = await exportPersonalData(appDb(), { userId: user.id, sessionToken }, address.data)
  if (answer === "invalid") return back("invalid")
  if (answer === "refused") return new NextResponse(null, { status: 404, headers: noStore })
  return new NextResponse(JSON.stringify(answer, null, 2), {
    headers: {
      ...noStore,
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="${exportFileName(new Date())}"`,
    },
  })
}
