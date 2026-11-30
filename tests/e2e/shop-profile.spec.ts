import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

import { expect, test } from "./fixtures"
import {
  expectAccessible,
  expectNoOverflow,
  isPhone,
  JOURNEY,
  once,
  oncePerEngine,
} from "./helpers"

// Ticket 01 walking skeleton. TEST-SEAMS S6 (HTTP against the production server) and S7 (browser + axe).
// Needs the seeded local database: `pnpm bootstrap` before `pnpm test:e2e`.
// PROFILE_EVIDENCE=1 also writes screenshots to docs/review/evidence/01-walking-skeleton/ (docs/06 evidence).
const PROFILE = "/shops/demo-print-house-01"

// D01 as TEST-SEAMS §2 defines it: capability, provision, evidence (spec §6 wording).
const D01 = [
  ["Digital", "In-house", "Owner reported · 12 Oct 2026"],
  ["Offset (sheetfed)", "In-house", "Editor checked · 03 Sep 2026"],
  ["Foil", "Outsourced", "Owner reported · 12 Oct 2026"],
  ["Die cutting", "Not confirmed", "Imported from Demo fixtures · 01 Aug 2026"],
  ["Binding", "In-house", "Owner reported · 12 Oct 2026"],
]

test.describe("shop profile: server responses (S6)", () => {
  test("renders the published demo shop from the database", async ({ request }, info) => {
    once(info)
    const res = await request.get(PROFILE)
    expect(res.status()).toBe(200)
    expect(res.headers()["cache-control"]).toContain("no-store")
    const html = await res.text()
    for (const text of ["Demo Print House 01", "Ghent", "Not provided", ...D01.flat()]) {
      expect(html, text).toContain(text)
    }
  })

  test("answers the same uncacheable 404 for unknown and unpublished slugs", async ({
    request,
  }, info) => {
    once(info)
    const bodies = []
    // Ticket 06: every status that is not published answers exactly like a slug that never existed (FR-019, FR-049).
    // A closed listing once published (D16) answers 410 and a merged one (D20) 308 instead (ticket 31, FR-019):
    // tests/e2e/listing-history.spec.ts.
    const paths = [
      "/shops/no-such-shop",
      "/shops/demo-draft-17",
      "/shops/demo-suppressed-15",
      "/shops/demo-suppressed-old-15",
      "/shops/demo-print-house-01-nl",
    ]
    const headers: string[][] = []
    for (const path of paths) {
      const res = await request.get(path)
      expect(res.status(), path).toBe(404)
      expect(res.headers()["cache-control"], path).toContain("no-store")
      bodies.push(await res.text())
      // Every header but the date: no header may tell an unpublished listing from a missing one.
      headers.push(
        Object.entries(res.headers())
          .filter(([name]) => name !== "date")
          .map(([k, v]) => `${k}: ${v}`)
          .sort(),
      )
    }
    expect(bodies[0]).toContain("This page isn’t available.")
    for (const [i, path] of paths.entries()) {
      expect(bodies[i], `${path}: no existence oracle`).toBe(bodies[0])
      expect(headers[i], path).toEqual(headers[0])
    }
  })

  // ADR-0007 §4 security review: no header, cookie, query, path spelling or method skips the status check.
  test("no request variant reaches an unpublished listing", async ({ request }, info) => {
    once(info)
    const draft = "/shops/demo-draft-17"
    const variants: [string, Parameters<typeof request.fetch>[1]?][] = [
      [draft, { method: "HEAD" }],
      [draft, { method: "POST" }],
      [draft, { headers: { rsc: "1" } }],
      [draft, { headers: { rsc: "1", "next-router-prefetch": "1" } }],
      [draft, { headers: { rsc: "1", "next-router-segment-prefetch": "/_tree" } }],
      [draft, { headers: { rsc: "1", "next-router-segment-prefetch": "/_full" } }],
      [draft, { headers: { "next-router-prefetch": "1" } }], // regression: the removed prefetch shortcut
      [draft, { headers: { purpose: "prefetch" } }],
      [draft, { headers: { "x-middleware-subrequest": Array(5).fill("proxy").join(":") } }],
      [draft, { headers: { "x-middleware-subrequest": Array(5).fill("middleware").join(":") } }],
      [draft, { headers: { "x-invoke-path": draft, "x-matched-path": "/shops/[slug]" } }],
      [draft, { headers: { "x-now-route-matches": "slug=demo-draft-17" } }],
      [draft, { headers: { "x-middleware-prefetch": "1", "x-nextjs-data": "1" } }],
      [draft, { headers: { "x-forwarded-host": "example.com" } }],
      [draft, { headers: { cookie: "__prerender_bypass=1; __next_preview_data=1" } }],
      [`${draft}?_rsc=1`],
      [`${draft}?__nextDataReq=1`],
      [`${draft}/`],
      ["/shops//demo-draft-17"],
      ["/shops/DEMO-DRAFT-17"],
      ["/shops/demo%2Ddraft%2D17"],
      [`${draft}.rsc`],
      [`${draft}.prefetch.rsc`],
      [`${draft}.segments/_tree.segment.rsc`],
      [`${draft}/opengraph-image`],
    ]
    for (const [path, options] of variants) {
      const label = `${options?.method ?? "GET"} ${path} ${JSON.stringify(options?.headers ?? {})}`
      const res = await request.fetch(path, options)
      expect(res.status(), label).toBe(404)
      expect(res.headers()["cache-control"], label).toContain("no-store")
      expect(await res.text(), label).not.toContain("Demo Draft 17")
    }
    // A forged server action is refused by Next.js (400) before any page renders.
    const action = await request.post(draft, { headers: { "next-action": "forged" } })
    expect(action.status()).toBe(400)
    expect(await action.text()).not.toContain("Demo Draft 17")
  })

  test("serves the published listing to page, HEAD and RSC requests", async ({ request }, info) => {
    once(info)
    expect((await request.head(PROFILE)).status()).toBe(200)
    for (const [path, headers] of [
      [`${PROFILE}.rsc`, {}],
      [PROFILE, { rsc: "1" }],
      [PROFILE, { rsc: "1", "next-router-segment-prefetch": "/_tree" }],
    ] as const) {
      const res = await request.get(path, { headers })
      expect(res.status(), path).toBe(200)
      expect(res.headers()["content-type"], path).toContain("text/x-component")
    }
  })

  test("keeps database credentials and server secrets out of client bundles", async ({}, info) => {
    once(info)
    // Every server-only secret (ADR-0008): the database URLs (each carries its role's password); the auth, MFA and
    // abuse keys; and (ticket 64, G1) the scheduler, Turnstile, mail, storage and geocoder secrets. Values are checked
    // where this run has them (playwright.config.ts gives the inert ones canaries); names always.
    const names = [
      "DATABASE_URL_PUBLIC",
      "DATABASE_URL_APP",
      "DATABASE_URL_AUTH",
      "DATABASE_URL_ADMIN",
      "DATABASE_URL_OPERATOR",
      "DATABASE_URL_LOADER", // the gazetteer loader's (geo-expansion ticket 04)
      "BETTER_AUTH_SECRET",
      "MFA_ENCRYPTION_KEY",
      "ABUSE_HMAC_SECRET",
      "CRON_SECRET",
      "TURNSTILE_SECRET_KEY",
      "SMTP_PASSWORD",
      "R2_ACCESS_KEY_ID",
      "R2_SECRET_ACCESS_KEY",
      "GEOCODER_API_KEY",
    ]
    const secrets = names.flatMap((name) => {
      const value = process.env[name]
      if (!value) return []
      // A URL's password is the secret part; the whole URL would also contain it.
      return name.startsWith("DATABASE_URL_") ? [new URL(value).password] : [value]
    })
    expect(
      secrets.length,
      "set the database URLs and secrets (pnpm db:env)",
    ).toBeGreaterThanOrEqual(9)
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) =>
        statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)],
      )
    for (const file of files(".next/static")) {
      const body = readFileSync(file, "utf8")
      for (const secret of secrets) expect(body.includes(secret), file).toBe(false)
      for (const name of names) expect(body.includes(name), `${file}: ${name}`).toBe(false)
    }
  })

  test("keeps the phone library on the server", async ({}, info) => {
    once(info)
    // Geo-expansion ticket 06 (ADR-0012 §7): libphonenumber-js and its metadata (keyed by country_calling_codes) are
    // server-only; the server output carries them, no client file does.
    const MARKER = "country_calling_codes"
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) =>
        statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)],
      )
    expect(files(".next/server").some((file) => readFileSync(file, "utf8").includes(MARKER))).toBe(
      true,
    )
    for (const file of files(".next/static"))
      expect(readFileSync(file, "utf8").includes(MARKER), file).toBe(false)
  })
})

test.describe("shop profile: in the browser (S7)", () => {
  test(
    "shows every capability with its provision and evidence label",
    JOURNEY,
    async ({ page }) => {
      await page.goto(PROFILE)
      await expect(
        page.getByRole("heading", { level: 1, name: "Demo Print House 01" }),
      ).toBeVisible()
      for (const [capability, provision, evidence] of D01) {
        const row = page.getByRole("row").filter({ hasText: capability })
        await expect(row).toContainText(provision)
        await expect(row).toContainText(evidence)
      }
    },
  )

  test(
    "offers a safe, keyboard-reachable website link with a visible focus ring",
    JOURNEY,
    async ({ page, browserName }, info) => {
      await page.goto(PROFILE)
      const website = page.getByRole("link", { name: /Visit website of Demo Print House 01/ })
      // Safari moves through links with Option+Tab; Tab alone skips them unless the user changes a setting.
      const next = browserName === "webkit" ? "Alt+Tab" : "Tab"
      await expect(website).toHaveAttribute("href", "https://demo-print-house-01.example/")
      await expect(website).toHaveAttribute("target", "_blank")
      await expect(website).toHaveAttribute("rel", /noopener/)
      await expect(website).toHaveAttribute("rel", /noreferrer/)
      for (
        let i = 0;
        i < 30 && !(await website.evaluate((el) => el === document.activeElement));
        i++
      ) {
        await page.keyboard.press(next)
      }
      await expect(website).toBeFocused()
      const ring = await website.evaluate((el) => ({
        visible: el.matches(":focus-visible"),
        width: parseFloat(getComputedStyle(el).outlineWidth),
      }))
      expect(ring.visible).toBe(true)
      expect(ring.width).toBeGreaterThanOrEqual(2) // TEST-SEAMS J5: computed outline ≥ 2px
      if (isPhone(info)) expect((await website.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    },
  )

  test("is accessible with no horizontal overflow", JOURNEY, async ({ page }, info) => {
    await page.goto(PROFILE)
    await expectAccessible(page)
    await expectNoOverflow(page)
    if (process.env.PROFILE_EVIDENCE === "1") {
      await page.screenshot({
        path: `docs/review/evidence/01-walking-skeleton/profile-${info.project.name}.png`,
        fullPage: true,
      })
    }
  })

  test(
    "client prefetch and navigation to an unpublished listing end on the 404 page",
    JOURNEY,
    async ({ page }, info) => {
      oncePerEngine(info)
      // Start on a route with no listing links: once the shared App Shell of /shops/[slug] is cached (a listing page, or
      // a link to one that the browser prefetched first), a prefetch sends nothing (Partial Prefetching carries no
      // URL-specific data in the shell). "/" shows listing links, so whether its own prefetch came first was a race.
      await page.goto("/about")
      // window.next.router is the App Router's debugging handle; links to listings arrive with the list (ticket 08).
      type NextWindow = {
        next: { router: { prefetch(href: string): void; push(href: string): void } }
      }
      // Every browser request for the draft goes through here, so each body is read before the page can discard it.
      const seen: { prefetch: boolean; status: number; body: string }[] = []
      await page.route(/\/shops\/demo-draft-17/, async (route) => {
        const res = await route.fetch()
        const prefetch = "next-router-prefetch" in route.request().headers()
        seen.push({ prefetch, status: res.status(), body: await res.text() })
        await route.fulfill({ response: res })
      })

      await page.evaluate(() =>
        (window as unknown as NextWindow).next.router.prefetch("/shops/demo-draft-17"),
      )
      await expect.poll(() => seen.some((r) => r.prefetch)).toBe(true)
      await page.evaluate(() =>
        (window as unknown as NextWindow).next.router.push("/shops/demo-draft-17"),
      )
      await expect(
        page.getByRole("heading", { level: 1, name: "This page isn’t available." }),
      ).toBeVisible()
      expect(seen.some((r) => !r.prefetch)).toBe(true)
      for (const { status, body } of seen) {
        expect(status).toBe(404)
        expect(body).not.toContain("Demo Draft 17")
      }
    },
  )

  test("the 404 page is accessible", JOURNEY, async ({ page }) => {
    await page.goto("/shops/no-such-shop")
    await expect(
      page.getByRole("heading", { level: 1, name: "This page isn’t available." }),
    ).toBeVisible()
    await expectAccessible(page)
  })
})
