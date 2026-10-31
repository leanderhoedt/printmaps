# 24: Share a profile: copy link and native share

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** S
**Status:** done
**Blocked by:** 09 (Shop profile)
**Sources:** FR-018 (copy link, Web Share), FR-014 (share action), FR-027 (copy URL) · COPY §7 (share strings) · docs/04 marketing flywheel

**What to build:** Anyone shares a shop profile in one tap: copy its link or open the phone's share sheet, with a text-only share card when images are not wanted.

**Demo:** On a profile use Copy link, and Share… on a phone browser.

## Boundaries
- **In:** "Share this profile" on the profile (Copy link; Share… where `navigator.share` exists), feedback through `lib/toast`, a text-only share card (name, place, confirmed capabilities, canonical URL), no PREPTA opt-in.
- **Out:** Share images (45), the owner kit (55).

## Acceptance criteria
- [x] Copy link copies the canonical URL and announces success through a status message.
- [x] Share… appears only where supported; cancel and failure are handled quietly.
- [x] Share text uses real fields only and no contact data.
- [x] Keyboard and screen-reader users can complete both actions.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E (clipboard permission in Chromium; share stub); axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane `t24-share-profile` (Claude, 2026-10-31, Node 24.14.1). TDD at two seams: the pure share text (`lib/shops/share.ts`, `tests/unit/share-text.test.ts`, red then green) and the browser surface (`tests/e2e/share.spec.ts`). Evidence per criterion:**
  - **Copy link:** copies the canonical URL (`NEXT_PUBLIC_SITE_URL` + `/shops/{slug}`) and announces "Link copied." through `lib/toast` (role `status`); a refused clipboard raises the error toast. e2e reads the clipboard back (Chromium, the only engine with clipboard permissions in Playwright).
  - **Share…:** rendered only where `navigator.share` exists (`useSyncExternalStore`, so the server renders without it); the stubbed sheet receives `{ title, text, url }`; a cancel (`AbortError`) shows nothing (e2e on Chrome, WebKit and Firefox). Without the API the button is absent (e2e).
  - **Real fields only:** "{shop}, {place}." plus "Reported in-house: …" and "Reported outsourced: …" for the processes and finishing of the capability sheet (said as reported, since the evidence labels live on the linked profile, docs/04); unconfirmed work, products, contact data and PREPTA never appear; the title follows COPY §10 (unit; e2e checks no `@` or phone number).
  - **Keyboard and screen readers:** both are buttons in a labelled region; Copy link works by Enter (e2e); the masthead's "Share" link jumps to the panel without JavaScript; the card's link stays selectable.
  - **ADR-0006:** shadcn Button; brand tokens; toasts only through `lib/toast`; axe clean and no overflow; 44 px buttons.
- **Not built:** the phone's sticky Website/Share bar of the approved design and the share images: both handed to ticket 45. `"use client"` covers only the buttons (`components/shop/share-buttons.tsx`).
- **Review:** one review agent reporting both axes separately (no critical or high); fixes in LANE-LOG.
- **FR states:** FR-018 partial: copy link and Web Share done, social artwork and its download are ticket 45. FR-027 partial: anyone, owners included, copies the profile URL with no PREPTA opt-in; the owner asset download is ticket 55.

