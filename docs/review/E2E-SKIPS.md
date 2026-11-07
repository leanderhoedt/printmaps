# Skipped e2e tests: inventory (2026-10-31; updated 2026-11-07: 261 skips)

Owner request (2026-10-31): inventory the 92 skipped e2e tests, explain each group, and say which must run before launch.

Source: the `pnpm test:e2e` run on the final `t46-press-kit` tree (402 passed, 92 skipped, exit 0); updated after the S7 change (see below). A skip in Playwright's count is one test in one project. There are 12 projects: 10 Chrome viewports (360, 390, 768, 1280 and 1440 wide, light and dark), plus WebKit (iPhone 13) and Firefox (1280), which run only the `@journey` tests.

**Result: no test is disabled.** Every skip is a deliberate per-project condition, and every skipped test passed in at least one project of the same run (checked in the run log).

| Group | Tests | Skips | Why | Where it runs |
|---|---|---|---|---|
| Once only | 20 tests: `chrome.spec.ts` (no chrome link to a missing route; favicon wiring), `explore.spec.ts` (no Explore payload carries a city-level stored point, ticket 14), `map.spec.ts` (markers are the results with public positions only; without the map library the list still works, ticket 11), `press.spec.ts` (every download serves its file), `shop-profile.spec.ts` S6 (published shop from the database; identical uncacheable 404 for unknown and unpublished slugs; no request variant reaches an unpublished listing; page, HEAD and RSC requests; database passwords and server secrets stay out of client bundles), `sign-in.spec.ts` (no Better Auth or database endpoint is served, ticket 83), `api.spec.ts` (all 5: the 400 limits, public fields and the stored-point scan, cursor pages, the bbox axis order, `radiusKm` by ranking distance; ticket 15), `pages.spec.ts` (Distance disabled without a place; widening from a later page starts over; a page past the end; ticket 15) | 180 (20 × 9) | `once()` in `tests/e2e/helpers.ts`: HTTP responses, bundle contents and link and favicon wiring give the same answer at every viewport and colour scheme (some use a browser page to read them) | `1440x900-light` |
| Once per engine | 3 tests: `shop-profile.spec.ts` S7 (client prefetch and navigation to an unpublished listing end on the 404 page), and `pages.spec.ts` Sort (the order in the link, focus kept, Back restores it) and Apply without JavaScript (ticket 15), all `@journey` | 27 (3 × 9) | `oncePerEngine()`: a browser behaviour that does not depend on the viewport, so once in Chrome, plus WebKit and Firefox | `1440x900-light`, WebKit iPhone 13, Firefox 1280 |
| Desktop header navigation | 1 test (`chrome.spec.ts:113`) | 4 | Phones show the Menu button instead of inline links (`isPhone`) | The 6 Chrome projects 768 wide and up |
| Phone menu | 1 test (`chrome.spec.ts:145`, `@journey`) | 7 | Wider screens show the links inline (`!isPhone`); this includes the Firefox 1280 project | The 4 Chrome phone projects and WebKit iPhone 13 |
| Admin (ticket 16) | 3 tests in `admin.spec.ts`: scenario 16 (`@journey`, `oncePerEngine`), the account without a role and the width sweep (`once`) | 27 (3 × 9) | Each test signs in and verifies codes, which count against the per-account limits shared by the whole run; the sweep itself visits 360, 390, 768, 1280 and 1440 in light and dark in one browser, so per-project copies would add nothing | Scenario 16: `1440x900-light`, WebKit iPhone 13, Firefox 1280; the other two: `1440x900-light` |
| Map on phones (ticket 11) | 2 tests in `map.spec.ts`: a card rings its marker and Esc returns focus; keyboard focus on a card rings its marker or cluster | 8 (2 × 4) | Pointing at or focusing a card beside the map is a side-by-side interaction (from 1024px); on phones the map sits above the cards and visitors tap markers (`isPhone`), which the J1 and cluster-list tests cover there | The 6 Chrome projects 768 wide and up |
| Explore on phones (ticket 08) | 2 tests: the keyboard path search → first card → profile, and the header's Explore link (`explore.spec.ts`) | 8 (2 × 4) | Phones use the Menu sheet and touch; the keyboard path and the inline header link are checked on wide screens (`isPhone`) | The 6 Chrome projects 768 wide and up |

## Before launch

None of these skips hides a gap in today's local runs. One thing still needs to run before the public release: **the once-only checks against the production build on the hosted stack** (staging), not only the local one. That means the S6 404 identity, `no-store`, RSC and HEAD variants, the service-role bundle scan, the favicon and chrome-link wiring and the press downloads. Ticket 66 (production readiness) runs them on staging, and ticket 64 (security verification) owns the S6 and bundle results.

The S7 client-navigation test was Chrome-only when this inventory started. It now runs on WebKit and Firefox as well (`oncePerEngine`, 2026-10-31).

When a new `once()` or `oncePerEngine()` test is added, it belongs in this table.

**Not a skip: the `publishing` project (ticket 25, 2026-11-07).** `tests/e2e/publishing.spec.ts` changes what every other test reads (it publishes, suppresses, restores and changes a precision, then puts each listing back), so it is ignored by the 12 projects and runs once as its own project after all of them (`dependencies` in `playwright.config.ts`), in Chrome at 1440 with reduced motion. It counts as 1 passed test, never as skips. If any other project fails, Playwright reports it as "did not run".
