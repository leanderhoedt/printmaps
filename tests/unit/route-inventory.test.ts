import { readdirSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

// Ticket 64, gap test G5 (docs/05 "accidental sales list"; FR-049): every Route Handler and generated file is on this
// reviewed list, with who may call it. A new route, such as an export of owner contacts, fails until it is reviewed.
// Personal data leaves only through the staff routes marked so.
const REVIEWED: Record<string, string> = {
  "app/admin/claims/[id]/documents/[doc]/route.ts": "editor, own claim, signed link; personal data",
  "app/admin/media/[id]/file/route.ts": "editor; unpublished media",
  "app/admin/media/upload/route.ts": "editor",
  "app/admin/privacy/export/route.ts": "admin; personal data (a requester's export)",
  "app/admin/social/image/route.ts": "editor",
  "app/api/activity/route.ts": "public, same-origin beacon; counts only",
  "app/api/cron/retention/route.ts": "the scheduler (CRON_SECRET)",
  "app/api/search/suggest/route.ts": "public; published names",
  "app/api/shops/route.ts": "public; published listings",
  "app/dashboard/claims/[id]/documents/route.ts": "claimant, own claim",
  "app/dashboard/shops/[id]/media/[media]/route.ts": "owner, own shop",
  "app/dashboard/shops/[id]/media/upload/route.ts": "owner, own shop",
  "app/media/[file]/route.ts": "public; published media only",
  "app/shops/[slug]/share-image/route.ts": "public; published listing",
  "app/capabilities/[slug]/opengraph-image.tsx": "public; published counts",
  "app/opengraph-image.tsx": "public",
  "app/places/[country]/[city]/opengraph-image.tsx": "public; published counts",
  "app/shops/[slug]/opengraph-image.tsx": "public; published listing",
  "app/robots.ts": "public",
  "app/sitemap.ts": "public; published pages",
}

describe("route inventory (G5)", () => {
  it("every route and generated file is a reviewed one", () => {
    const found = readdirSync("app", { recursive: true, encoding: "utf8" })
      .filter((f) => /(^|\/)(route\.ts|opengraph-image\.tsx|robots\.ts|sitemap\.ts)$/.test(f))
      .map((f) => path.join("app", f))
      .sort()
    expect(found).toEqual(Object.keys(REVIEWED).sort())
  })

  it("only staff routes are marked as returning personal data", () => {
    for (const [route, who] of Object.entries(REVIEWED))
      if (who.includes("personal data")) expect(route, who).toMatch(/^app\/admin\//)
  })
})
