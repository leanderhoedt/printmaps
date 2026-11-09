# 50: Shop media uploads with rights checks and moderation

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** L
**Status:** ready-for-agent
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
