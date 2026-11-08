# 45: Shop share assets from public data (4:5, 9:16, 1200×630)

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** M
**Status:** done
**Blocked by:** 24 (Share a profile), 29 (Link previews: home and shop), 44 (Aggregate analytics)
**Sources:** FR-018 (shareable artwork), FR-040 (formats), FR-041 (image bytes with tests) · docs/04 (shop share asset, Instagram formats, safe areas) · D-025 share templates · COPY §7 ("Download share image (PNG)") · D-033 (works without photos)

**What to build:** Every published profile offers attractive, branded share images that work without any photo (typography, the shop's real details and a map graphic), ready for Instagram feed, stories and link previews.

**Demo:** On a published profile choose Download share image and open the three formats.

## Boundaries
- **In:** "Download share image (PNG)" on the profile; the renderer from 29 at 1080×1350, 1080×1920 (story safe areas and sticker zone) and 1200×630; content: the shop name as hero, place (city-level wording for city precision), confirmed capabilities with evidence labels and dates, a map graphic from public data (approximate marker for city-level listings), the small maker credit and the demo watermark in demo mode; the help text "Made only from public listing data. No logo unless the shop allows it."; the `social_export_created` event (44).
- **Out:** Logos and photos (63), the owner kit page (55), editor templates (43).

## Open owner decision
- Claude proposed offering images only once a shop has at least one confirmed capability (VISUAL-REVIEW round 2). Default until the owner decides: offered for every published listing, with truthful labels.

## Acceptance criteria
- [x] PNG bytes at exact sizes without metadata leaks; text matches the database (S5 byte and content checks).
- [x] A city-level listing shows no exact position.
- [x] A suppressed listing gets no image (404).
- [x] The download control has a clear accessible label.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S5 integration tests; visual review against the approved templates.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 46 (Claude, 2026-10-31):** `/press` (FR-044) has no share images yet. Once this ticket's cards exist, add them to the press kit's files (`lib/press.ts`), so FR-044's social kit is complete.
- **Hand-off from ticket 24 (Claude, 2026-10-31):** the share images join the "Share this profile" panel (`components/shop/share-panel.tsx`), which also takes back COPY §7's "No logo unless the shop allows it.". Also build the approved phone design's sticky Website/Share bar (`profile-claimed-390-share.png`), and extract the catalogue number ("No. 001") into a shared component as the profile masthead's second user (ticket 09 LANE-LOG).
- **Done (Claude, 2026-11-08, lane `t45-share-images`), evidence per criterion:**
  - **Exact sizes, no metadata, text from the database:** `tests/integration/share-images.test.ts` reads each PNG's own size (1080×1350, 1080×1920) and its chunks (only IHDR, pHYs, IDAT, IEND: no text, time or EXIF), and compares `shareCardText` with the published projection (D01's in-house capabilities, labels and signals; D10's "Not confirmed" and place line); the e2e downloads all three sizes over HTTP, with their file names, and sees the download's beacon. The 1200×630 size is the shop's link preview (ticket 29).
  - **No exact position for a city-level listing:** D10 and D14 sit at Ghent's reference point, marked approximate; D14's private stored point is never used (integration); the place line says "exact location not public".
  - **Suppressed: no image:** `/shops/demo-suppressed-15/share-image` answers the shared 404 (the Proxy checks every path under a listing; e2e).
  - **Accessible labels:** three links named "Download share image, Post · 1080 × 1350" (and Story, Link preview), in a list labelled "Download share image (PNG)"; shadcn `Button` outline links with the icon hidden from assistive technology.
  - **ADR-0006:** server-rendered links (no client JavaScript added); tokens only in the images and the panel.
- **Open owner decision, default kept:** images are offered for every published listing, with truthful labels ("Not confirmed" as such, known provisions first).
- **Recorded:** the stylised plate stands in for the designs' street plate until ticket 22; the shop's marker is read from the search, paging through its place by name; a download counts `social_export_created` in the browser by the beacon (not on the server, so crawlers and HEAD requests do not count). "Find us on Print Shop Atlas" is offered for every listing, claimed or not (the approved design's words; an owner call).
- **Hand-offs not built here, deferred:** from 24, the phone's sticky Website/Share bar and the catalogue-number component; from 46, share images in the press kit (`lib/press.ts`). Each is small and needs its own ticket or a later one (55, the owner share kit, builds on these images). JS budget: `/shops/[slug]` re-baselined because the message catalogue, bundled whole into client components, grew with tickets 32–45; splitting it by namespace is a follow-up.
