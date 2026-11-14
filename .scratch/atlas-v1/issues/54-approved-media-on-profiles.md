# 54: Approved media on profiles with credit and allowed-use checks

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** in-progress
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
- **Implemented (Claude, 2026-11-14, lane `t54-profile-media`); store and delivery in ADR-0011 (proposed):**
  - **Rights on every render path:** migration 0039's `public_shop_media` (the profile) and `public_media_file` (the file route): an image shows only when approved, allowed on the profile, its alt text, rights holder and licence recorded, its listing published, and none of its shown text (alt, credit, holder) erased since the approval. Security definer, owned by `media_keeper`; the public role executes the two functions only (no table, no `is_erased` oracle); pgTAP allowlist updated. Share images and press use stay ticket 63's (their render paths read nothing of this).
  - **Optimised images:** an approval writes WebP derivatives at 480 and 960 px (never wider than the original); the profile's Photos card uses them with `srcset`, `sizes`, width and height, alt text and the credit (the credit line, or "© {rights holder}", Claude's draft copy); otherwise the branded placeholder.
  - **Takedown:** "Take down" on the listing's admin page (a confirmation; media_withdraw checks the stepped-up session) deletes the record, the original and the derivatives in one transaction and expires the listing's cache tags; `/media/[file]` asks the database on each request, so delivery stops at once, shared caches within five minutes (`s-maxage=300`).
  - **Evidence:** `tests/integration/media.test.ts` "S6" (D23: incomplete rights, other uses, a waiting image, a draft listing never show; a credit line and an erased credit; derivatives without metadata; the route's names and headers; takedown deletes everything and the route answers 404): 24 passed. `tests/e2e/media-publishing.spec.ts` (D23 demo: two approvals through the queue, only the profile-allowed image on the profile with its credit, axe, the editor's takedown, the profile and the route drop it). `pnpm test:db` PASS.
  - **Blocked (credentials):** the R2 driver behind `lib/media/store.ts` and production uploads wait for the authorised Cloudflare account (D-067); nothing is provisioned.
