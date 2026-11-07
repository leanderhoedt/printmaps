# 43: Editor social asset generator (Instagram templates)

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** L
**Status:** done
**Blocked by:** 13 (Capability filters), 16 (Editor MFA and admin shell), 29 (Link previews: home and shop)
**Sources:** FR-041, FR-040 (1080×1350, 1080×1920, 1200×630 templates) · docs/04 (Instagram formats, content series, editorial safeguards) · COPY §10 · D-025 social designs · D-033 (useful templates without the photo pipeline)

**What to build:** Editors create Instagram-ready posts and stories (city "Print Map" covers, "Finishing Finder" features, story covers and shop spotlights) from live data without a developer, and download real image files.

**Demo:** As an editor, create a Print Map city cover and a story, and download them.

## Boundaries
- **In:** An admin generator (MFA) with the COPY §10 templates (The Print Map — No. {nn}; Finishing Finder: {Finishing}; Story/Reel cover; shop spotlight); headline input within brand rules; city or shop selection; stylised map illustration (no photos needed); counts only from the database; export at 1080×1350, 1080×1920 (safe areas) and 1200×630 as PNG or JPEG; the footer "Counts from Print Shop Atlas, {date} · A project by PREPTA"; demo watermark in demo mode; spotlights only for shops chosen per the methodology rules (editor choice or shop opt-in, never commercial relationship).
- **Out:** Photo insets (63).

## Acceptance criteria
- [x] Every template exports bytes at exact sizes (S5) with numbers equal to the database queries.
- [x] Capabilities appear only with their evidence labels; no unsupported claim.
- [x] Non-editors get 403; MFA is required.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S5 integration tests; visual review.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Built (Claude, 2026-11-07, lane `t43-social-generator`), evidence per criterion:**
  - **Exact sizes, numbers equal to the database:** `tests/integration/social.test.ts` draws every template at each size it comes in and reads the PNG's own width and height (1080×1350, 1080×1920, 1200×630); Ghent's counts equal independent SQL over the published projections (shops in the place; shops with Digital in-house; positions for every listing but the hidden); Finishing Finder's total equals the count of shops that report the finishing. The e2e fetches each PNG over HTTP as a stepped-up editor and checks its size.
  - **Capabilities only with their evidence labels:** Finishing Finder and Shop spotlight print each capability with its provision and its §6 evidence label (owner reported, editor checked, imported from …), the search's first capability being the searched one (ticket 41); "As reported by each shop, not a quality guarantee."; a definition only when approved, or a labelled draft in demo mode (D-035).
  - **Non-editors and MFA:** `/admin/social` and its image route sit under `/admin`: the Proxy answers the ordinary 404 for anyone without a role and 403 for staff without a step-up (D-043, as for every admin page); the page and the route check the staff decision themselves; signed out, the image route is the 404 (e2e).
  - **ADR-0006:** Server Component page with shadcn `NativeSelect`, `Input`, `Label`, `Button`; a GET form that works without JavaScript; swept at 360–1440 in light and dark with axe; the PNGs use lib/og's token colours, faces and marks.
  - **Inputs:** zod over every query field (template, a size it comes in, slugs and term ids, an issue number 1–99, a headline of at most 60 characters with no figure or "#" that passes the shared COPY §9/§12 rules); a spotlight needs the editor to confirm the shop agreed (methodology: only with its permission); the download's file name is built from validated slugs only; the route answers `private, no-store`, and 503 when the staff check cannot run.
  - **Layouts hold:** a headline is sized by its text and capped at two lines on every template and size; Finishing Finder shows at most three shops with "{shown} of {n}"; the evidence includes the longest allowed headline on each.
- **Deviations recorded** in `docs/review/evidence/43-social/README.md` and COPY §10: the stylised plate instead of the OpenStreetMap street plate until the tiles decision (ticket 22, as ADR-0009); "{m} report {process} in-house" (the count includes unchecked capabilities); Finishing Finder follows the approved design (in-house and outsourced, each labelled) rather than COPY's "report it in-house"; unnumbered rows; no catalogue number on a spotlight; disclosures at 26px.
- **Not built (recorded):** JPEG export (PNG only: `ImageResponse` writes PNG, and PNG is what Instagram keeps sharpest); photo insets (63).
