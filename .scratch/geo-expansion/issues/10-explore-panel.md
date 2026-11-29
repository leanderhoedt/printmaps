# 10: Explore panel: the area in view and richer cards

**Wave:** owner request (2026-11-29) · **Size:** M
**Status:** needs-triage
**Blocked by:** 03 (Same-named places)
**Sources:** owner request of 2026-11-29 · FR-011 and FR-032 (neutral order, no paid placement) · FR-015 (missing data
stated) · FR-016 and ADR-0011 (approved media, credit, delivery) · docs/05 (evidence labels) · COMPONENT-STATES §3 (the
directory card) · `docs/review/TAXONOMY-FIVE-APPROVAL-2026-11-22.md`

**What to build:** The results panel beside the map (`components/discovery/results-shell.tsx`) has a heading naming the
region or country in view with its count ("Flemish Region · 12 shops"). Each card (`components/discovery/shop-card.tsx`)
shows the shop's logo or photo when one is approved for it, a one-line description, and its main capabilities as tags.

**Demo:** On labelled fixtures: pan Explore over Ghent (the heading names the region), out to Belgium (the country), and
across the Dutch border (a neutral "In this view"); compare a card with an approved logo, one with none, and one whose
image an editor has just taken down.

## Boundaries
- **In:** the heading: the smallest area every result in view shares (region, else country, else "In this view"), with
  the existing in-view count, announced politely when it changes; the card image: only approved media whose rights are
  recorded and whose allowed uses cover cards, through the media route (ADR-0011: checked per request, `no-store`), a
  fixed frame so nothing shifts as it loads, alt text from the record, and a branded, typographic placeholder of the same
  size when there is none (FR-016, never a made-up picture); a one-line description, cut with an ellipsis, the full text
  on the profile; the card's capabilities (up to three, as today) as tags that keep their provision mark and evidence
  label in text, so no tag ever reads as verified without an editor's check.
- **Out:** open roles or hiring; reviews, ratings; any "Featured", "Sponsored" or promoted card, badge or position (spec
  §0.6, FR-032: no pay-to-rank); a bigger or earlier card for a shop with an image.

## Owner blockers
- Capability tags need approved taxonomy terms: the five active terms await the owner
  (`TAXONOMY-FIVE-APPROVAL-2026-11-22.md`); until then a non-demo database has no capabilities and cards show the missing
  state (FR-015).
- Whether an image approved for `profile` may also show on cards, or cards need their own allowed use
  (`0037_media_assets.sql:54-55` allows `profile`, `share_assets`, `press`).
- A card-sized derivative: today's are 480 and 960 px (ADR-0011 §2); each card image is one uncached request to the media
  route, a cost ADR-0011 accepted for profiles.
- Design approval of the new card and heading (COMPONENT-STATES change).

## Acceptance criteria
- [ ] The heading names the region, the country or "In this view" correctly for the three demo views, and its count
      equals the in-view count.
- [ ] A card shows an image only when the media route would serve it; a taken-down image disappears on the next request
      and the placeholder shows; no layout shift (CLS checked in e2e).
- [ ] The order of results is identical with and without media and descriptions (integration test over the ranking
      source, FR-011).
- [ ] Each tag's accessible text includes its provision and evidence label; unapproved or inactive terms never show.
- [ ] No "Featured" or "Sponsored" string in `messages/` or components (content lint).
- [ ] At 360, 390, 768, 1280 and 1440 wide, light and dark, the panel and cards match the approved design; axe clean;
      first-load JS within budget.

## Verification
- `pnpm test:integration` (search, media); `pnpm test:e2e` (explore, results-first, map selection, media);
  `pnpm budget`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
