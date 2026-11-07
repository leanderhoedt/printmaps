# 25: Publish, suppress and restore: one source of public truth

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** done
**Blocked by:** 08 (Explore list), 09 (Shop profile), 16 (Editor MFA and admin shell), 82 (Server data access on pg), 84 (Staff MFA on the new stack)
**Sources:** FR-019 (suppressed 404), FR-034 (suppressed records queue), FR-035, FR-048, FR-049 · TEST-SEAMS S2, S6 · docs/03 state and failure handling · docs/05 (location privacy)

**What to build:** Editors control what is public: publishing a draft makes it appear everywhere at once, and suppressing makes it vanish everywhere at once, indistinguishable from a listing that never existed.

**Demo:** As an editor, publish D17 and see it in search; suppress D01 and open its profile (404); restore it.

## Boundaries
- **In:** `lib/listings` publish, suppress and restore with reasons and audit events; cache tags per listing and per listing collection, invalidated on every change for every surface that registers a tag (profile, search, map and API now; later surfaces register theirs); editors change `location_precision` (exact, city, hidden) with a reason; admin actions behind MFA. A queue of suppressed listings in `/admin` with reasons, dates and restore.
- **Out:** Merges, renames and archiving (31), sitemap (30), link previews (29).

## Acceptance criteria
- [x] Publishing D17 makes it appear in search, map and profile without a redeploy; suppressing D01 makes profile, API and search answer exactly as for a listing that never existed, within the same request cycle.
- [x] Restore brings it back.
- [x] Changing precision to city removes the stored point from every public payload (test).
- [x] Every action records actor, reason and time; MFA is required.
- [x] Editors see a queue of suppressed listings with reasons and a restore action (FR-034).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S2 and S6 integration tests; e2e editor flow.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 08 (Claude, 2026-10-31):** publishing must refuse an exact listing without a point: `search_shops` would give it no distance and sort it last. (A table constraint would also reject draft fixtures, so the check belongs to publishing.)
- **Hand-off from ticket 16 (Claude, 2026-10-31, D-043):** every editor or admin Server Action starts with `staffSession()` (`lib/auth/staff.ts`) and refuses unless `access.status === "allowed"`; pages under `/admin` get Proxy's 404/403 and still check themselves. Do not add an admin RPC callable by `authenticated`: write through the Server Action (service role, audited). New admin pages need no Proxy change (the matcher covers `/admin/:path*`).
- **Neon migration (D-044, 2026-10-31):** publishing writes, cache invalidation and admin actions depend on the new data access (82) and the ported staff guard (84); start after both.
- **Hand-off from ticket 15 (Claude, 2026-11-07):** `/api/shops` sends `Cache-Control: no-store` and Explore's search is uncached; when this ticket adds tags, the search and the API register the collection tag. Keyset pages already survive a suppression between two pages (`tests/integration/discovery.test.ts`, "continues after the last row").
- **Done (Claude, 2026-11-07, lane `t25-publishing`).** Evidence per criterion:
  - Publish D17, suppress D01, restore, within the request cycle: `tests/e2e/publishing.spec.ts` (profile 404 → 200 for D17, in the API, on Explore and on the map; D01's 404 byte- and header-identical to an unknown slug's, gone from the API and Explore; restored to 200), `tests/integration/listings.test.ts` (projections, search and the Proxy check follow at once). The cached profile follows a precision change at once (`updateTag`); search, map and API are never cached (ADR-0007 amendment, 2026-11-07).
  - Precision to city removes the stored point: integration (the point as a lng/lat pair, by value, in `search_shops`, `public_shops`, `searchShops` with a place and a box; D01's ranking distance equals D10's) and e2e (profile, Explore after the map is ready, three API queries).
  - Actor, reason and time with MFA: migration 0009 writes the audit event in the same transaction (`listing.published|suppressed|restored|precision_changed`, `db_role` `listing_publisher`); the database checks the role and the caller's live session token (signed in within 12 hours, stepped up with a registered factor); refusals tested for a stranger, an editor without a step-up, expired, 13-hour-old and foreign sessions, an unregistered factor and the app role holding a step-up's ids (ADR-0008 amendment); the Server Action refuses before reading the form (`tests/unit/listing-actions.test.ts`).
  - Suppressed queue (FR-034): `/admin/listings` lists suppressed listings first with reason and date; restore is on each listing's page; a precision change keeps the suppression reason (integration).
  - ADR-0006: shadcn `Badge` and `AlertDialog` added with the pinned CLI, restyled, on `/design-system`; `NativeSelect`, `Textarea`, `Button`, `AlertBanner`; the admin sweep (axe and overflow at 360/390/768/1280/1440, light and dark) covers the queue, a listing's done and error states and the open confirmation.
  - Migration 0009 has a documented rollback; no new table; pgTAP `listing_publisher.test.sql` and the role allowlists in `public_access.test.sql`.
  - Concurrency: two editors at once give one `done`, one `conflict` and one audit event (integration).

