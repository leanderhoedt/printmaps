# 04: Site header, footer, maker credit and message catalogue

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** M
**Status:** done
**Blocked by:** 01 (Walking skeleton)
**Sources:** FR-002, FR-004, FR-030 (D-027 long attribution) · COPY §2, §4, §9 · COMPONENT-STATES §6 · D-029 and LOGO-SPEC wiring · spec §0.4 (internationalisation-ready) · COPY header ("strings ship from one message catalogue")

**What to build:** Every page shares the approved compact header, mobile menu and footer with the plain maker credit, and all interface copy comes from one message catalogue, so Dutch and French can be added later without touching components.

**Demo:** Open any page at 390 and 1440 px: header, mobile menu, footer with the long attribution, skip link; set demo mode to see the ribbon.

## Boundaries
- **In:** Header with the lockup and navigation, mobile menu (shadcn sheet or dialog), footer with the long attribution, PREPTA as plain text unless `NEXT_PUBLIC_PREPTA_URL` is configured (then a labelled outbound link with documented static UTM parameters only), skip link, favicon and Apple touch icon wiring from public/brand, "ILLUSTRATIVE · DEMO DATA" ribbon in demo mode, a message catalogue seeded from COPY.md. Navigation shows only routes that exist; each route ticket adds its own link. No theme switch.
- **Out:** Landing (23), legal pages (60), about (17).

## Acceptance criteria
- [x] Header and footer match COMPONENT-STATES and the approved prototypes at 360/390/768/1280/1440 in light and dark (no redesign).
- [x] The footer shows the COPY §2 long attribution; PREPTA is plain text without a configured URL, and with one it is a labelled link carrying only documented static UTM parameters.
- [x] The skip link is the first focusable element; every chrome control has a visible focus ring.
- [x] No chrome link points at a route that does not exist (e2e crawl).
- [x] Favicon set wired as LOGO-SPEC §4 specifies.
- [x] Chrome strings come from the message catalogue; a test fails on hard-coded user-facing strings in chrome components.
- [x] The demo ribbon shows exactly when demo mode is on.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E chrome tests including J8 (maker credit on home and footer), axe, keyboard.
- Unit test for the catalogue rule.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

- **Lane `t04-site-chrome` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion:**
  - **Header and footer** (`components/brand/site-chrome.tsx`, `components/brand/site-nav.tsx`) follow COMPONENT-STATES §6 and atlas.css §6 (no redesign):
    - the sticky header with the lockup;
    - the primary links at 15 px, with the current route underlined in vermilion ink;
    - the "For shop owners" secondary button;
    - on phones, a 44 px Menu button that opens a full-height shadcn sheet: links at the title size plus the owner button at full width, "Close menu" from the catalogue;
    - the footer on the prototype's 4/4/4 grid with the sample stripe, the lockup and the long maker credit.
    - Screenshots for every project (Chrome 1440, 1280, 768, 390 and 360 in light and dark; WebKit; Firefox): `docs/review/evidence/04-site-chrome/` (`CHROME_EVIDENCE=1 pnpm test:e2e`).
  - **Navigation:**
    - It shows only routes that exist. None exists yet, so the live header shows the lockup alone; each route ticket adds its entry (and ticket 07 the owner button) in `lib/site-nav.ts`.
    - The navigation, the owner button and the phone menu are exercised in the chrome preview on `/design-system` (section 08). It renders the same `SiteHeader` with links to existing routes and its own landmark label.
    - `usePathname` sits inside a Suspense boundary with a hook-free fallback, as the Next docs require for layouts under Cache Components. A probe build without the boundary also passed today, because the only dynamic route opts out (`instant = false`), so the boundary covers later dynamic routes.
  - **PREPTA:**
    - It is plain text without `NEXT_PUBLIC_PREPTA_URL` (read at build time).
    - With an https URL it becomes a link that opens in a new tab, shows ↗, is announced to screen readers, and carries only the documented static referral parameters. Any configured query is dropped (COPY §4, D-036, `lib/prepta.ts`).
    - Tests: `tests/unit/chrome-copy.test.ts` and `tests/unit/chrome-render.test.tsx` (the rendered footer with and without a URL).
  - **Skip link:** first, with the 3 px focus ring (DESIGN-TOKENS §4), moving focus into `main`. Test: "the skip link comes first …" (also on WebKit and Firefox).
  - **No dead chrome links:** an e2e crawl of the header and footer links on every page gets 200 for each.
  - **Favicons:** wired as LOGO-SPEC §4 specifies, each served with its type. Test: "favicons are wired …".
  - **Message catalogue:**
    - Chrome and system-page strings (404, error, 503) come from `messages/en.json`, seeded from COPY.md, through `lib/messages.ts`; the page title comes from it too.
    - `tests/unit/chrome-copy.test.ts` parses the chrome and system-page files with TypeScript and fails on hard-coded JSX text, string or template children and user-facing attribute literals. Its self-test covers each form; red check: the previous `site-chrome.tsx` failed it.
    - Profile copy moves to the catalogue with ticket 09.
  - **Demo ribbon:**
    - "Illustrative · demo data" shows above the header exactly when `DEMO_MODE=true`. It is fixed per build (`next.config.ts` `env`), so every page of a build agrees.
    - Tests: rendered on and off in `chrome-render.test.tsx`; e2e on every page of the demo build.
  - **ADR-0006:**
    - the shadcn Sheet (now with a `closeLabel` prop) and Button, Lucide icons, brand tokens only, a shared cva for nav links;
    - Server Components except the client leaves that need the pathname and the sheet;
    - axe clean (home, profile, 404, design-system and the open menu), touch targets ≥ 44 px on phones.
- **Results (final):** `pnpm check` exit 0 (59 unit) · `CHROME_EVIDENCE=1 pnpm test:e2e` exit 0 (211 passed; the menu test 55/55 over 5 repeats on three phone projects) · `pnpm budget` exit 0. First-load JS of the page routes rose from 179.8 to 187.5 kB gzip with the client navigation; the baseline was re-recorded with that reason (LANE-LOG).
- **FR states:**
  - FR-002: chrome done for existing routes; each route ticket adds its link, and the footer links come with tickets 17 and 60.
  - FR-004: chrome part done.
  - FR-030: footer maker credit done (About: ticket 17).

