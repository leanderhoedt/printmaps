# 10: Explore panel: the area in view and richer cards

**Wave:** owner request (2026-11-29): direction approved, visual design pending · **Size:** M
**Status:** needs-triage
**Blocked by:** 03 (Same-named places); the owner's approval of the validation mockups
**Sources:** D-084 §11 · FR-005 and FR-003 (v1.4) · FR-011 and FR-032 (neutral order, no paid placement) · FR-015 ·
FR-016 and ADR-0011 (approved media, delivery, withdrawal) · docs/05 (evidence labels) · COMPONENT-STATES §3 (the
directory card) · `docs/review/TAXONOMY-FIVE-APPROVAL-2026-11-22.md` (five definitions approved by the owner on
2026-11-29, D-084 §12)

**What to build:** The results panel beside the map (`components/discovery/results-shell.tsx`) gets an area heading
with an accurate matching count, and each card (`components/discovery/shop-card.tsx`) shows the business name, its
location, an approved logo or photograph (compact logos preferred), a concise description where available, up to three
relevant recorded capabilities with their provision and evidence labels, and the existing profile and website actions.

**Demo:** On labelled fixtures: search Ghent ("Ghent"), pan to the Flemish Region, then Belgium, then across the Dutch
border ("Belgium and Netherlands"), then over a mixed view ("In this view"); compare cards with a logo, a photograph and
no image; take an image down and reload.

## Design approval first
- Actual responsive validation mockups before any broad visual change, showing: cards with logos; cards with photos;
  cards without imagery; long business names; missing capabilities; different evidence and provision states; the
  selected marker and card; the mobile bottom sheet; the landscape side panel; empty results.

## Boundaries
- **In:**
  - **Heading:** from the actual search scope or visible map area, not the first page of results (Ghent; Flemish
    Region; Belgium; Belgium and Netherlands; "In this view" when no precise heading can be established reliably); total
    matching results labelled apart from viewport-limited ones.
  - **Media:** a new explicit allowed use, `directory_card` (`0037_media_assets.sql:54-55`), never inferred from
    `profile`; the private store and withdrawal model of ADR-0011 kept (checked per request, no caching that outlives a
    withdrawal); a small card-sized derivative; lazy loading; a fixed image frame (no layout shift); the branded
    placeholder when there is no approved image; never a made-up photograph.
  - **Description:** one concise line where the listing has one; the full text stays on the profile.
  - **Capabilities:** up to three, approved active terms only, each with its provision and evidence label in text.
  - **Measurement** for a representative results page: added R2 reads, Vercel function invocations, image transfer and
    browser performance (LCP, CLS), and per-card requests reduced where the architecture can do it safely.
- **Out:** featured or paid slots; sponsored positions; any ranking benefit for imagery; PREPTA-customer advantages;
  larger promotional cards; ratings, hiring or other marketplace functions.

## Acceptance criteria
- [ ] The owner's approval of the mockups is linked under `## Comments` before the visual work merges.
- [ ] The heading gives the five demo labels correctly; its count matches the scope it names; total and in-view counts
      are labelled apart.
- [ ] A card shows an image only with `directory_card` allowed and the media route willing to serve it; a taken-down
      image is gone on the next request and the placeholder shows; no layout shift (CLS measured in e2e).
- [ ] The order of results is identical with and without media, descriptions, ownership and commercial affiliation
      (integration test over the ranking source, FR-011).
- [ ] Each capability's accessible text includes its provision and evidence label; an unapproved or inactive term never
      shows.
- [ ] No "Featured", "Sponsored" or promoted string or style exists (content lint).
- [ ] The measurement report is linked under `## Comments`; first-load JS within budget.
- [ ] At 360, 390, 768, 1280 and 1440 wide, light and dark, the panel and cards match the approved mockups; axe clean.

## Verification
- `pnpm test:integration` (search, media); `pnpm test:e2e` (explore, results-first, map selection, media); `pnpm budget`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** updated for D-084 §11 (heading from the scope, `directory_card`, card derivative, measurements,
  mockups first, neutrality list). The five taxonomy definitions it depends on were approved by the owner the same day
  (D-084 §12); NL and FR aliases stay unapproved.
