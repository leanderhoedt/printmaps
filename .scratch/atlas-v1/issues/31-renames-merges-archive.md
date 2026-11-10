# 31: Renames, merges and archived listings (308/410)

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 25 (Publish, suppress, restore)
**Sources:** FR-019 (308/410 matrix), FR-035 (merge) · TEST-SEAMS S6 (D16, D20) · docs/03 (`shop_slugs`)

**What to build:** Old and duplicate addresses keep working safely: renamed and merged shops redirect to the right profile, closed shops say they are no longer listed without revealing a name, and nothing hidden can be enumerated.

**Demo:** Open /shops/demo-merged-20 (308 to D01) and /shops/demo-archived-16 (410).

## Boundaries
- **In:** Slug history with 308 to the current slug, only towards published listings; merging a duplicate gives a 308 to the canonical listing and keeps history; archived listings answer 410 with a generic page that shows no name; a historical slug of a suppressed or archived listing answers with that listing's own status; privacy erasure answers 404, never 410; admin merge and archive actions with audit events.
- **Out:** Sitemap (30) already excludes these listings.

## Acceptance criteria
- [x] D20 redirects 308 to D01; a renamed fixture redirects 308; D16 answers 410 without its name; a suppressed listing's old slug answers exactly like an unknown slug.
- [x] Redirect targets are published listings only (test).
- [x] All of these stay out of sitemap, search, link previews and API.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S6 integration tests; admin e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 25 (Claude, 2026-11-07):** status changes go through `change_listing_status` (migration 0009), which allows only draft/pending → published, published → suppressed and suppressed → published; archiving adds its transition there, with its audit action, and `staff_listings` leaves archived listings out today.
- **Done (Claude, 2026-11-10, lane `t31-renames-merges`):** migration 0030. Past slugs in `shop_slugs`, one listing's for ever (triggers on both tables, with an advisory lock; nomination approval numbers on past them). A merged duplicate is archived with `merged_into`; a merge moves the capability rows and owners the canonical listing lacks (rows whole, evidence kept), re-points what was merged into the duplicate (no chains), and waits for pending claims, different owners or an open removal request. `archived_at` marks a closed or merged listing, never published again: suppressing it gives the 404, restoring returns it to closed. `resolve_listing_slug` decides `/shops/<slug>` in proxy.ts: the profile; a 308 (`no-store`) to the published listing's current slug, path and query kept; the 410 with the approved "no longer listed" page (validation set, D-025), which names no shop, fetched from the site origin and sent with the status (Next.js ignores a status on a rewrite); or the unknown slug's 404 for drafts, pending, suppressed and never-published listings. A merged duplicate answers as its canonical listing (D-061, pending the owner). Admin: close (confirmed), merge into another listing (by slug or profile address, confirmed), rename, a Closed and merged group. Fixtures: D16 and D20 once published, D20 merged into D01, past slugs of D01, D15 and D16.
  - Evidence: `tests/integration/listing-history.test.ts` (18), `tests/unit/listing-actions.test.ts` (the curation action: tags of both listings, refusals, the canonical address parsed), `db/tests/public_access.test.sql` (both roles' exact grants), `tests/e2e/listing-history.spec.ts` (308s with path and query, `no-store`; 410 with no name, its preview the 404; a suppressed listing's past slug identical to an unknown one; the 410 page's axe and widths) and `tests/e2e/listing-history-publishing.spec.ts` (an editor renames, merges and closes). Sitemap, search, API and previews read only published listings (`public_shops`); D16 and D20 stay out of them (`tests/e2e/seo.spec.ts`).
  - Review: two axes, twice. Round 1: one high fixed (a merged duplicate of a suppressed listing answered 410: it now answers as its canonical listing), and its mediums (chains, removal requests on closed listings, restore republishing a closed shop, the approved 410 copy, cached 308s, a loopback fetch, wider grants than needed). Round 2: no critical or high; its medium fixed (a closed listing suppressed since could be kept in a merge) and its lows (never-public past slugs, a slug lock, the closed-listing suppress copy, a rejected removal's restore tested, one test helper). Left as is: an editor who saw a listing published and suppresses it after it was closed gets the suppression (the more hidden state), so ticket 47's decisions work unchanged; the slug-making code repeats 0012's (a comment cites it).
- **Wave regression (Claude, 2026-11-10, main `8f32e3b`):** the full e2e suite (every width 360/390/768/1280/1440 in light and dark, axe and overflow, WebKit and Firefox journeys, the publishing project) 1200 passed, 0 failed, 833 skipped (once-per-run and journey-only guards); `pnpm check`, integration, pgTAP, budget, `auth:verify` (local), secret scan and dependency audit as in STATUS. The ADR-0006 criterion is checked on that run.
