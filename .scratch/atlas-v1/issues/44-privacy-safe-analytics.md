# 44: Privacy-safe aggregate analytics

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** M
**Status:** done
**Blocked by:** 09 (Shop profile), 13 (Capability filters), 16 (Editor MFA and admin shell), 26 (Nominate a shop)
**Sources:** FR-033, FR-012 (no precise location) · spec §1 success metrics (north star) · docs/04 analytics event dictionary · D-019 · TEST-SEAMS S9, J7 · D-033 (measure meaningful activity without invasive tracking)

**What to build:** The team sees meaningful activity (searches, filters, profile opens, website clicks, nominations, claims, share images and PREPTA resource opens) as aggregate counts, with no cookies, no third parties and nothing personal.

**Demo:** Search, filter and open profiles, then read the counts in the admin Activity view; check that no cookie was set.

## Boundaries
- **In:** A server-side `recordEvent` with the docs/04 events `search_performed`, `filter_applied`, `profile_opened`, `external_shop_click` and `nomination_submitted`; later tickets wire theirs: `listing_claim_approved` (48), `social_export_created` (45, 55), `prepta_resource_opened` (56); aggregate counters only (no IP, raw query, session id or coordinates); an admin "Activity" view (MFA) with daily and weekly counts and the north-star proxy (profile opens and website clicks after a search); the J7 check (no cookies, allowlisted origins only).
- **Out:** The growth funnel report (70).

## Acceptance criteria
- [x] Events are stored as aggregates; the schema has no personal-data column (test).
- [x] Visiting public routes sets no cookie (J7).
- [x] The admin view shows counts per event and period.
- [x] Raw queries and coordinates are never recorded (test).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S9 integration tests; J7 e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Done (Claude, 2026-11-08, lane `t44-activity`), evidence per criterion:**
  - **Aggregates, no personal-data column:** `activity_counts` (migration 0015) has exactly day, event, dimension and count (`tests/integration/activity.test.ts` reads the columns); the table's check allows only the events and dimensions of docs/04 "Measurement definitions"; `atlas_app` reaches it only through `record_activity` and `staff_activity` (pgTAP pins `activity_recorder`'s grants).
  - **No cookie (J7):** nine public routes set no cookie and request no other origin (`tests/e2e/activity.spec.ts`); the beacon is a same-origin `sendBeacon` that reads and sets no cookie.
  - **Counts per event and period:** `/admin/activity` (stepped-up staff) shows each event over the last 7 days against the 7 before, the north-star proxy, and 14 days by day; seeded counts prove a day's row, the previous week and the north star (`tests/e2e/admin.spec.ts`).
  - **No raw query or coordinates:** the app drops anything off the list and the database refuses it (integration); the e2e reads every beacon body: an event and a dimension, never the place, the query or the slug.
  - **ADR-0006:** Server Component page with the shadcn `Table` (now able to make its scroll container a focusable, named region); two client leaves (`ActivityBeacon`/`ProfileOpened`, `ShopWebsiteLink`) and `PathMemory` in the layout; swept at every width in light and dark with axe.
  - **Migration 0015:** reversible, rollback written in it; RLS on the table.
- **Wired here:** `search_performed`, `filter_applied`, `profile_opened`, `external_shop_click` (cards, the map, lists, profiles), `nomination_submitted`. Later tickets call `recordEvent` for `listing_claim_approved` (48), `social_export_created` (45, 55) and `prepta_resource_opened` (56); their dimension is "".
- **Recorded:** counts are indicative: no per-address limit (it would mean keeping addresses), counts dropped while the app's database pool is busy, bots without JavaScript not counted; an edge rate rule is ticket 64's. The privacy page (60) should say that the atlas counts activity in aggregate, without cookies.
