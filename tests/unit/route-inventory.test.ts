import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

import { describe, expect, it } from "vitest"

// Ticket 64, gap test G5 (docs/05 "accidental sales list"; FR-049): every Route Handler and generated file is on this
// reviewed list, with who may call it. A new route, such as an export of owner contacts, fails until it is reviewed.
// Personal data leaves only through the staff routes marked so (admin/claims documents, admin/privacy/export).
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

// Server Actions are endpoints too: each file of them, and who may call it. Each action reads its caller itself.
const ACTIONS: Record<string, string> = {
  "app/add-shop/actions.ts": "public (Turnstile, rate-limited)",
  "app/admin/claims/actions.ts": "editor",
  "app/admin/imports/actions.ts": "editor",
  "app/admin/listings/actions.ts": "editor",
  "app/admin/media/actions.ts": "editor",
  "app/admin/mfa/actions.ts": "editor or admin enrolling or stepping up",
  "app/admin/nominations/actions.ts": "editor",
  "app/admin/reports/actions.ts": "editor",
  "app/dashboard/shops/[id]/actions.ts": "owner, own shop",
  "app/dashboard/shops/[id]/media/actions.ts": "owner, own shop",
  "app/login/actions.ts": "public (Turnstile, rate-limited)",
  "app/report/[shopId]/actions.ts": "public (rate-limited)",
  "app/shops/[slug]/claim/actions.ts": "signed-in account",
}

const files = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).map((f) => path.join(dir, f))

describe("route inventory (G5)", () => {
  it("every route and generated file is a reviewed one", () => {
    const found = files("app")
      .filter((f) =>
        /\/(route|opengraph-image|twitter-image|icon|apple-icon)\.tsx?$|\/(robots|sitemap|manifest)\.ts$/.test(
          f,
        ),
      )
      .sort()
    expect(found).toEqual(Object.keys(REVIEWED).sort())
  })

  it("every Server Action file is a reviewed one", () => {
    const found = [...files("app"), ...files("lib"), ...files("components")]
      .filter((f) => /\.tsx?$/.test(f) && /^["']use server["']/m.test(readFileSync(f, "utf8")))
      .sort()
    expect(found).toEqual(Object.keys(ACTIONS).sort())
  })
})
