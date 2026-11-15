# 54: Approved media on profiles with credit and allowed-use checks

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 09 (Shop profile), 50 (Media upload and moderation)
**Sources:** FR-016 (credit, `allowed_uses` checked on every render path, alt text) · docs/03 (expired rights disabled quickly, caches invalidated) · docs/05 (copyright takedown) · D-025 profile design

**What to build:** Profiles show approved logos and photos with credit and alt text, only where their rights allow, and a takedown removes them everywhere quickly.

**Demo:** Open the D23 profile: only the profile-allowed image shows, with credit; take it down as an editor.

## Boundaries
- **In:** The profile renders approved media with credit and alt text; every render path checks `allowed_uses` (the profile needs `profile`); the branded placeholder when there is none; a takedown or expiry action unpublishes media and invalidates caches; optimised images with sizes and alt text.
- **Out:** Use in share images and templates (63).

## Acceptance criteria
- [x] D23: the asset with incomplete rights never shows; the asset with `allowed_uses=[profile]` shows on the profile only.
- [x] A takedown removes the media from the profile and caches (test).
- [x] Images are optimised, alt text is present and credit is visible.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S5 and S6 integration tests; e2e with axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 50 (Claude, 2026-11-13):** approved images are in `media_assets` (status `approved`, `allowed_uses`, alt text, credit) with their file in the media store's public area (`lib/media/store.ts`, local only: D-067). This ticket picks the production store and its public delivery with the owner (no provider is provisioned; never the tile bucket). The render path must show only `approved` rows whose `allowed_uses` holds `profile`, with their alt text and credit, and must not show text `public.is_erased` refuses for the listing (an erasure after approval does not yet rewrite a stored image's text). A withdrawal deletes the record and both files; refresh the profile's cache tags then (`publicTags`).
- **Implemented (Claude, 2026-11-14, lane `t54-profile-media`); store and delivery in ADR-0011 (proposed):**
  - **Rights on every render path:** migration 0039's `public_shop_media` (the profile) and `public_media_file` (the file route): an image shows only when approved, allowed on the profile, its alt text, rights holder and licence recorded, its listing published, and none of its shown text (alt, credit, holder) erased since the approval. Security definer, owned by `media_keeper`; the public role executes the two functions only (no table, no `is_erased` oracle); pgTAP allowlist updated. Share images and press use stay ticket 63's (their render paths read nothing of this).
  - **Optimised images:** an approval writes WebP derivatives at 480 and 960 px (never wider than the original); the profile's Photos card uses them with `srcset`, `sizes`, width and height, alt text and the credit (the credit line, or "© {rights holder}", Claude's draft copy); otherwise the branded placeholder.
  - **Takedown:** "Take down" on the listing's admin page (a confirmation; media_withdraw checks the stepped-up session) deletes the record, the original and the derivatives in one transaction and expires the listing's cache tags; `/media/[file]` asks the database on each request, so delivery stops at once. *(Superseded 2026-11-15: it said "shared caches within five minutes (`s-maxage=300`)"; since the owner's correction nothing caches the bytes, see below.)*
  - **Evidence:** `tests/integration/media.test.ts` "S6" (D23: incomplete rights, other uses, a waiting image, a draft listing never show; a credit line and an erased credit; derivatives without metadata; the route's names and headers; takedown deletes everything and the route answers 404): 24 passed. `tests/e2e/media-publishing.spec.ts` (D23 demo: two approvals through the queue, only the profile-allowed image on the profile with its credit, axe, the editor's takedown, the profile and the route drop it). `pnpm test:db` PASS.
  - **Blocked (credentials):** the R2 driver behind `lib/media/store.ts` and production uploads wait for the authorised Cloudflare account (D-067); nothing is provisioned.
- **Review (two-axis, 2026-11-14) and fixes (Claude):** 0 critical, 0 high, 5 medium, 8 low. Fixed:
  - M1 the credit-line hint now says an empty one credits the rights holder ("© Jane Doe"), so an uploader knows before sending; M2 the owner page's lede no longer says profiles show no images; the copy is recorded as Claude's drafts (COPY.md).
  - M3 ADR-0011 now says what the code does: approval also releases the original to `public/` (kept for later uses, never served); object deletion is inside the transaction but not transactional (a failed commit leaves a record without files, which the route answers 404); the profile is cached per instance (ADR-0007), so other instances refresh within their cache lifetime (up to an hour) while the image no longer loads; the takedown help says the same.
  - M4 the publishing e2e now checks the Photos card with an image at 360, 390, 768, 1280 and 1440 in light and dark (axe, overflow; screenshots with `MEDIA_EVIDENCE=1`).
  - M5 a takedown is its own action: `media_take_down` (staff only, approved images only) audited as `media.taken_down` with ids and kind (no reason text, as 0037's trail); integration-tested (an owner is refused, the audit row, a second takedown is "gone").
  - Low: the route answers 503 `no-store` when the database cannot check the rights (L10); a width with a leading zero is not a second name for a file (L9); `sizes` is the full width below lg (L7); photos keep within 24rem in height (L8); the admin preview's alt is empty since its description follows (L13); stale comments updated.
  - Not changed: L6 the store lists the public area to find a record's derivatives (fine on disk; the R2 driver will delete the known names, ADR-0011); L8 dark logos on the card's ground in dark mode (an owner's logo file decides its own contrast); L11 no rights expiry date: an editor takes an image down when rights end (a decision for the owner if dated rights are wanted); L12 D23 is made by the tests ("Demo Rights {stamp}"), not seeded: the TEST-SEAMS demo opens that listing.
- **Done (Claude, 2026-11-15):** landed on main `c656a37` (LANE-LOG); every criterion above checked against the tests and evidence named in these comments. Production delivery waits for the owner: ADR-0011's path is proposed, and the R2 driver needs the authorised Cloudflare account (D-067); until then uploads work only with the local store.
- **Owner correction (2026-11-15, ADR-0011 accepted with it):** no shared or browser caching of access-controlled media until revocation is demonstrated. `/media/[file]` now answers `private, no-store` (the earlier `s-maxage=300` is gone), and the profile reads its images on every request (`getProfileMedia`, outside the per-instance page cache), so a takedown leaves every server's pages at once; a URL obtained before the takedown answers 404 (integration and publishing e2e). The takedown help says so, and that copies saved elsewhere are beyond the atlas's control.
