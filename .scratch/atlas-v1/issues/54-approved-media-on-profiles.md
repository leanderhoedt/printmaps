# 54: Approved media on profiles with credit and allowed-use checks

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 09 (Shop profile), 50 (Media upload and moderation)
**Sources:** FR-016 (credit, `allowed_uses` checked on every render path, alt text) · docs/03 (expired rights disabled quickly, caches invalidated) · docs/05 (copyright takedown) · D-025 profile design

**What to build:** Profiles show approved logos and photos with credit and alt text, only where their rights allow, and a takedown removes them everywhere quickly.

**Demo:** Open the D23 profile: only the profile-allowed image shows, with credit; take it down as an editor.

## Boundaries
- **In:** The profile renders approved media with credit and alt text; every render path checks `allowed_uses` (the profile needs `profile`); the branded placeholder when there is none; a takedown or expiry action unpublishes media and invalidates caches; optimised images with sizes and alt text.
- **Out:** Use in share images and templates (63).

## Acceptance criteria
- [ ] D23: the asset with incomplete rights never shows; the asset with `allowed_uses=[profile]` shows on the profile only.
- [ ] A takedown removes the media from the profile and caches (test).
- [ ] Images are optimised, alt text is present and credit is visible.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S5 and S6 integration tests; e2e with axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 50 (Claude, 2026-11-13):** approved images are in `media_assets` (status `approved`, `allowed_uses`, alt text, credit) with their file in the media store's public area (`lib/media/store.ts`, local only: D-067). This ticket picks the production store and its public delivery with the owner (no provider is provisioned; never the tile bucket). The render path must show only `approved` rows whose `allowed_uses` holds `profile`, with their alt text and credit, and must not show text `public.is_erased` refuses for the listing (an erasure after approval does not yet rewrite a stored image's text). A withdrawal deletes the record and both files; refresh the profile's cache tags then (`publicTags`).
