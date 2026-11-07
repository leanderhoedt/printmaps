# 30: Sitemap, robots and index eligibility

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** S
**Status:** ready-for-agent
**Blocked by:** 25 (Publish, suppress, restore)
**Sources:** FR-042, FR-019 (exclusion), FR-049 · docs/04 on-site SEO

**What to build:** Search engines see exactly the published, useful pages and nothing else.

**Demo:** Open /sitemap.xml and /robots.txt; suppress a shop and reload the sitemap.

## Boundaries
- **In:** An XML sitemap of published profiles (eligible place and capability pages register themselves later); robots rules per TEST-SEAMS S6 (`/admin`, `/dashboard`, `/api`, `/report` and the auth routes disallowed; link-preview images stay crawlable because they are not under `/api`); noindex on /explore filter variants beyond the canonical base; canonical tags; suppression and archiving remove entries through cache tags.
- **Out:** Place and capability eligibility (40, 41).

## Acceptance criteria
- [ ] The sitemap lists exactly the published fixtures; suppressing one removes it (test).
- [ ] robots.txt disallows `/admin`, `/dashboard`, `/api`, `/report` and the auth routes (TEST-SEAMS S6); preview images stay reachable.
- [ ] Non-canonical explore URLs carry noindex.

## Verification
- S6 integration tests.
- Standard gates (spec.md §6): `pnpm check`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 25 (Claude, 2026-11-07):** listing changes expire the tags in `publicTags` (`lib/listings.ts`); add the `sitemap` tag there when the sitemap is cached, so a suppressed listing leaves it at once.
