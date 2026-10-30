# 40: City pages

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 08 (Explore list), 30 (Sitemap and robots)
**Sources:** FR-039 (places), FR-042, FR-054 (gazetteer slugs and aliases) · docs/04 on-site SEO · `content/` intros

**What to build:** Real city pages help people find print shops through search engines, but only when there is enough real content.

**Demo:** Open /places/be/ghent, /places/be/gent (308) and /places/be/liege (noindex).

## Boundaries
- **In:** `/places/[country]/[city]` with a query-backed shop list from the discovery module; an approved intro from `content/` (`approved_by` and date); canonical English-exonym slugs with alias 308s (`/places/be/gent` → `/places/be/ghent`); index and sitemap only with ≥ 3 published shops and an approved intro, otherwise noindex and no sitemap entry; zero shops → 404; internal links between places and profiles; honest JSON-LD; cache tags.
- **Out:** Link previews (42).

## Acceptance criteria
- [ ] Ghent (≥ 3 fixtures and an intro) is indexable and in the sitemap; Liège (1 shop) is noindex and absent from the sitemap; an empty place answers 404.
- [ ] The alias redirect is a 308.
- [ ] Suppressing shops below the threshold flips eligibility (test).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S6 integration tests; e2e with axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
