# 30: Sitemap, robots and index eligibility

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** S
**Status:** done
**Blocked by:** 25 (Publish, suppress, restore)
**Sources:** FR-042, FR-019 (exclusion), FR-049 · docs/04 on-site SEO

**What to build:** Search engines see exactly the published, useful pages and nothing else.

**Demo:** Open /sitemap.xml and /robots.txt; suppress a shop and reload the sitemap.

## Boundaries
- **In:** An XML sitemap of published profiles (eligible place and capability pages register themselves later); robots rules per TEST-SEAMS S6 (`/admin`, `/dashboard`, `/api`, `/report` and the auth routes disallowed; link-preview images stay crawlable because they are not under `/api`); noindex on /explore filter variants beyond the canonical base; canonical tags; suppression and archiving remove entries through cache tags.
- **Out:** Place and capability eligibility (40, 41).

## Acceptance criteria
- [x] The sitemap lists exactly the published fixtures; suppressing one removes it (test).
- [x] robots.txt disallows `/admin`, `/dashboard`, `/api`, `/report` and the auth routes (TEST-SEAMS S6); preview images stay reachable.
- [x] Non-canonical explore URLs carry noindex.

## Verification
- S6 integration tests.
- Standard gates (spec.md §6): `pnpm check`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 25 (Claude, 2026-11-07):** listing changes expire the tags in `publicTags` (`lib/listings.ts`); add the `sitemap` tag there when the sitemap is cached, so a suppressed listing leaves it at once.
- **Done (Claude, 2026-11-07, lane `t30-sitemap-robots`), evidence per criterion:**
  - **The sitemap lists exactly the published fixtures.** `tests/e2e/seo.spec.ts`: the public pages, and exactly the published profiles (compared with `/api/shops`). D15, D16, D17 and D20 are absent. `publishing.spec.ts` (through 25) checks that suppressing D01 removes it and restoring brings it back.
    - The sitemap reads the published projection at every request (`lib/shops/sitemap.ts`), with no cache.
    - Reason: a cache would expire only on the instance that took the change, while the others kept a suppressed shop listed (ADR-0007 amendment).
    - `publicTags` still expires `sitemap` (TEST-SEAMS S6), for a CDN purge at deployment (64).
  - **robots.txt.** `seo.spec.ts`:
    - `/admin`, `/dashboard`, `/api`, `/report`, `/login`, `/auth` and `/design-system` are disallowed;
    - the preview images (`opengraph-image`) and `/_next` are not;
    - the sitemap is named.
  - **Noindex on Explore variants.** An Explore link whose canonical is not the plain `/explore` (a place, filters, a view of the map, a page) is noindex, with links followed only as the site's rule allows (`exploreRobots`, `tests/unit/seo.test.ts`). Tracking and presentation parameters keep the site's rule.
  - **Also done:**
    - canonical tags on the home, about, methodology and press pages;
    - the site's robots rule in one place (`lib/seo.ts`: noindex, nofollow until the release gate), which the login and callback pages and Explore never loosen.

