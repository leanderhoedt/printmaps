# 46: Press kit page

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** S
**Status:** done
**Blocked by:** 17 (About and methodology)
**Sources:** FR-044 · COPY §2, §9 (press: long attribution, creator credit) · docs/04 marketing release acceptance

**What to build:** Journalists, creators and partners find a one-sentence description, the maker disclosure, approved images and attribution guidance in one linkable place.

**Demo:** Open /press and download the logo files.

## Boundaries
- **In:** `/press` from Markdown in `content/`: one-sentence description, long attribution, downloadable approved logo files from public/brand, approved images only, attribution guidance, link to the methodology.
- **Out:** The launch note (68).

## Acceptance criteria
- [x] The page renders from content; the maker disclosure is visible (J8).
- [x] Downloads are the approved files; no unlicensed shop image appears.
- [x] No "independent" claim (content lint).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E with axe; content lint.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane `t46-press-kit` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion:**
  - **Renders from content, maker disclosure visible (J8):** `app/press/page.tsx` renders `content/pages/press.md` through the editorial Markdown renderer (ticket 17); the long attribution, "A project by PREPTA" and the D-038 paragraph are on the page. e2e `tests/e2e/press.spec.ts` (journey: also WebKit and Firefox).
  - **Approved files only, no unlicensed shop image:** every file in `public/brand` is a byte-identical copy of a file in `docs/brand/logo` and each PNG has the stated size (`tests/unit/press-kit.test.ts`); every download link answers 200 with its image type (e2e). The page shows no shop image or screenshot. Exception, for the owner: the 4× lockups are new renders of the approved lockups by the same generator (`export-png.mjs`, same geometry), added because the 1× lockups are 497 px wide (D-041, LOGO-SPEC §4; to drop them, remove their rows in `lib/press.ts`).
  - **No "independent" claim:** `content/pages/press.md` and `messages/en.json` are in the content lint (`tests/unit/content-lint.test.ts`, passing).
  - **Honest coverage (owner):** the kit gives no shop count, says the atlas starts in Belgium and is not complete, names every evidence label including "Imported from source" (not checked by us), says some listings start from licensed data, and asks writers not to call a listing verified.
  - **ADR-0006:** a Server Component page; the cards are a custom domain component composing the shadcn Button (`asChild` links with `download`); brand tokens only, including two fixed logo-ground tokens (DESIGN-TOKENS §6, existing values); axe clean at every width and theme; downloads reachable by keyboard; 44px targets on phones (Button `sm`).
- **FR states:** FR-044 partial: the page, maker disclosure, description, logo files, social avatar and attribution guidance are done; share images (the social kit's cards) are ticket 45.
- **Open for the owner:** the press contact (no `CONTACT_EMAIL` yet, ticket 60); approved screenshots for press use; "Press" in the footer is Claude's addition (COPY §4).
- **Review (Claude, 2026-10-31):** two-axis `/code-review` of `eb61f3a`, no critical or high finding; fixes and kept items in LANE-LOG.
