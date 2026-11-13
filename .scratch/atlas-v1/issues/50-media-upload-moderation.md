# 50: Shop media uploads with rights checks and moderation

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** L
**Status:** in-progress
**Blocked by:** 25 (Publish, suppress, restore), 48 (Owner dashboard)
**Sources:** FR-016 (rights, `allowed_uses`, alt text), FR-034 (media queue) · spec §8 scenario 11 · docs/03 media · docs/05 upload controls · TEST-SEAMS S5 (M-OK, M-FAKE, M-BIG, M-ANIM) · COPY §7 ("No photos yet")

**What to build:** Owners and editors add rights-cleared logos and photos; files are checked, stripped of location metadata and reviewed before anything becomes public.

**Demo:** Upload M-OK.jpg, M-FAKE.png and M-BIG.jpg from the dashboard; approve M-OK as an editor.

## Boundaries
- **In:** Uploads from the dashboard and admin; magic-byte type check, size, dimension and animation limits, filename sanitising; EXIF/GPS stripping; rights fields (licence declaration, attribution, copyright holder, consent evidence), `allowed_uses` (profile, share_assets, press) and alt text required before publication; a private draft bucket; a media moderation queue (MFA); approval copies the file to the public bucket; rejected files never reach the public CDN; rate limits.
- **Out:** Profile display (54), use in share images and templates (63).

## Acceptance criteria
- [ ] An unapproved media draft and its stored file are gone 30 days after upload, and kept at 30 days − 1 s (S9, ticket 61's purge extended).
- [ ] Scenario 11: M-FAKE (HTML bytes), M-BIG (12 MB) and disallowed animation are rejected; M-OK is accepted with its GPS EXIF removed (byte check).
- [ ] Nothing is public before approval; rejected files never appear in the public bucket (storage test).
- [ ] Alt text and rights fields are required before approval.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.
- [ ] Ticket 92 (D-052): a caption, alt text or file name that holds a value erased from the listing is refused (`public.is_erased(listing, value)`), and uploaded images lose their location metadata (EXIF GPS) before storage, so a home address removed with "town only" cannot return through a photo (integration).

## Verification
- S5 byte-level integration tests; e2e upload; security tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 61 (Claude, 2026-11-09):** FR-051 "unapproved media drafts: 30 days" and "DB rows **and** storage objects": extend `public.retention_purge` (migration 0023) and `lib/retention.ts` with this ticket's drafts, deleting the stored object as well as the row, with the same period − 1 s / + 1 s test in `tests/integration/retention.test.ts`, and add the class to `docs/operations/RETENTION.md`. Acceptance criterion: "An unapproved media draft and its stored file are gone 30 days after upload, and kept at 30 days − 1 s (S9)."
- **Implemented (Claude, 2026-11-13, lane `t50-media`), under the owner's instructions of 2026-11-12** (no new production storage provider without approval; pinned sharp; a safe allowlist; re-encode and strip EXIF/GPS; no remote URL fetching; no SVG; the tile bucket not reused):
  - **Migration 0037:** `media_assets` (kind, status, the file's type, size, pixels and SHA-256, the cleaned upload name, alt text, rights holder, licence declared, credit line, consent evidence, `allowed_uses`, uploader, decision and the editor's reason), RLS, its own NOLOGIN owner `media_keeper`; `media_add` (an owner of the listing with a live session, or a stepped-up editor; 20 an hour per account; a value erased from the listing refused in every text field and the file name, D-052), `listing_media`, `staff_media_queue`, `media_file`, `media_decide` (`rights_incomplete` without alt text, holder, licence or a use; a rejection needs a reason), `media_withdraw` (deletes the record), `media_purge` (owned by `retention_purger`, with a delete policy limited to expired unapproved rows). The audit trail names ids, kinds and decisions only.
  - **`lib/media`:** `process.ts` (the first bytes name the type: JPEG, PNG, WebP or a still GIF made a PNG; SVG and everything else refused; 4 MB, 64 to 8,000 px a side, 40 MP; an animated GIF, WebP or PNG refused; re-encoded by sharp 0.35.5, now a pinned direct dependency, upright, sRGB, without EXIF, GPS, XMP or other metadata); `store.ts` (the local store under `MEDIA_DIR`, private and public areas; files named by a fresh id; no production store, D-067); `assets.ts` (each file move inside the transaction that records it: an approval copies to the public area, a rejection keeps it private, a withdrawal or purge deletes both); `upload.ts`.
  - **Screens:** `/dashboard/shops/[id]/media` (the upload form, the owner's images as stored, with their state and Remove), linked from the dashboard; the same form on `/admin/listings/[id]` for editors; `/admin/media`, the queue (the image as stored, its description, rights and uses, Approve or Reject with a reason), linked from `/admin` with its count. Private files are served only to staff or the listing's owners, never cached, sandboxed (`/admin/media/[id]/file`, `/dashboard/shops/[id]/media/[media]`). Server Actions take up to 5 MB (next.config.ts).
  - **Retention:** the retention job deletes unapproved images and their files 30 days after upload (`lib/retention.ts`, `docs/operations/RETENTION.md`).
  - **Evidence:** `tests/integration/media.test.ts` (M-FAKE, M-BIG, M-ANIM refused with their reason; M-OK re-encoded without EXIF, GPS or camera make, checked in the bytes and by sharp; nothing in the public area before approval, a rejected file never; `rights_incomplete`; withdrawal deletes both files; only owners and stepped-up editors; erased values refused; the hourly limit; the 30-day purge at − 1 s and at 30 days, through the retention job), `tests/e2e/media.spec.ts` (the owner's journey with M-FAKE, M-BIG and M-OK at every width and on WebKit and Firefox, axe and overflow; an editor approves from the queue), the fixtures and their generator in `tests/fixtures/media/`.
  - **Not done here:** the profile display and the public delivery of approved files (ticket 54, which picks the production store with the owner); use in share images (63). Until then approved images are kept but shown nowhere, and the owner's page says so.
- **Review (Claude, 2026-11-13):** two axes, no critical or high. Fixed on the lane:
  - An import rollback would delete a draft with images and leave their files: an import's draft now takes no images (`draft`), so only listings a rollback never deletes have them (D-063).
  - The personal-data export lists the images an account sent, with their rights details (`images_sent`; 0031's function wrapped, not copied).
  - An approval checks the erased values again (`erased`), so a value erased after the upload never becomes public with the image. Still open for ticket 92's scrub and ticket 54: an erasure does not yet rewrite a waiting or approved image's stored text; ticket 54's render path must not show text `is_erased` refuses.
  - A failed media purge no longer hides the retention job's cache refresh (logged and counted as `media_drafts_failed`; the rows stay for the next run).
  - The hourly limit counts additions from the audit trail (a withdrawal gives none back), is asked before a file is decoded, and holds under concurrent uploads (an advisory lock per account).
  - Uploads go to Route Handlers (`/dashboard/shops/[id]/media/upload`, `/admin/media/upload`) with a same-origin check and a 4 MB + framing cap read from Content-Length before the body: Server Actions keep Next.js's 1 MB limit everywhere.
  - An approval whose commit fails takes its file out of the public area again; an approval keeps no reason (a short one crashed the page); the form empties after an image is sent, shows field errors with a missing file, and posts (never GETs) before JavaScript loads; "Removed." only when something was; copy (an editor may approve their own upload; "30 days after it was sent"); `media_keeper` in the pgTAP allowlists; tests for animated WebP and APNG, the private file's headers, the export, the draft refusal and the erasure at approval.
  - Left as is: `/admin` counts up to 200 waiting images (the queue's page size); the CSV import form has the same pre-hydration GET (its own ticket, not this lane's).
