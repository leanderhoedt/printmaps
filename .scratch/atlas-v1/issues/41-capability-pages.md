# 41: Capability pages

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** S
**Status:** ready-for-human
**Blocked by:** 40 (City pages)
**Sources:** FR-039 (capabilities), FR-042, FR-037 (definitions) · spec §3

**What to build:** Pages per process or finishing explain the craft in plain words and list eligible shops, giving specialty searches a strong landing point.

**Demo:** Open /capabilities/risograph and an inactive capability (404).

## Boundaries
- **In:** `/capabilities/[slug]` for active taxonomy values with their approved definitions; eligible shops ordered by the FR-011 ranking (no editorial boosts); index and sitemap only with ≥ 3 published shops, otherwise noindex; internal links; honest JSON-LD; shared eligibility logic with 40.
- **Out:** Link previews (42).

## Acceptance criteria
- [ ] An active capability with ≥ 3 shops is indexable; an inactive one answers 404; one with fewer shops is noindex.
- [x] Ordering follows FR-011 exactly.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S6 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Built (Claude, 2026-11-07, lane `t41-capability-pages`). One criterion waits on the owner.**
  - **Waiting: "an active capability with ≥ 3 shops is indexable."** That needs an approved definition. Only the owner approves copy (ADR-0004), and no definition is approved yet (D-035). Filling `approved: { by, date }` on a term in `content/taxonomy/*.yaml` makes its page indexable and puts it in the sitemap, once 3 published shops list it with a known provision. No code change is needed. The rule is `capabilityIndexable`, unit-tested in `tests/unit/list-pages.test.ts`, and the counts are integration-tested in `tests/integration/list-pages.test.ts`. Until then every capability page is noindex and none is in the sitemap (`tests/e2e/capabilities.spec.ts`).
  - **404:** an inactive term (`risograph`, which D-035 keeps inactive, so the ticket's demo link is a 404 today), an unknown term, a product and a wrong-case slug. The Proxy decides before the page streams, with a 503 when the check fails (`tests/integration/proxy-unavailable.test.ts`).
  - **Ordering, FR-011:** the cards are the order of `/api/shops` for the same filter without a place: by name, no editorial boost (`capabilities.spec.ts`). The page says "Sorted by name, never by payment."
  - **Honest cards:** each card leads with the page's capability, with its provision and evidence, "Not confirmed" included. Search puts the filtered terms first, which Explore's filtered cards now also do (`lib/discovery/search.ts`; integration and e2e on die-cutting).
  - **Threshold:** only shops that list the capability as in-house or outsourced count towards the 3. The heading counts every shop listed, as Explore does.
  - **Internal links:** a profile's process and finishing link to their capability pages. Each page links to the same search in Explore.
  - **JSON-LD:** CollectionPage with the listed profiles. The DefinedTerm, and the meta description, appear only for an approved definition. A draft shows on the page in demo mode only, labelled (D-035).
  - **Shared with 40:** the list section (`components/discovery/listed-shops.tsx`), its JSON-LD (`shopListJsonLd`) and the index rule (`listIndexable`).
  - **ADR-0006:** Server Components; the shadcn `Button`; `ShopCard`; the empty state is `EmptyPanel`. Axe and no overflow at every width in light and dark. No fixture term is active without shops, so the empty panel has no e2e case.
  - **Migrations:** none.
