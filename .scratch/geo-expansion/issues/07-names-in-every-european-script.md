# 07: Names in every European script

**Wave:** 2 · Europe · **Size:** M
**Status:** needs-triage
**Blocked by:** 03 (Same-named places)
**Sources:** ADR-0012 §4 · FR-006 · FR-011 (name order) · docs/02-BRAND-SYSTEM.md (typography) · DESIGN-TOKENS · JS and
asset budget (docs/06)

**What to build:** Shop and place names in extended Latin (Polish, Czech, Romanian, Croatian, Hungarian, Maltese), Greek
and Cyrillic show in the brand typefaces, are found by search with or without their accents, sort as letters, and get
readable ASCII slugs.

**Demo:** Labelled fixture shops "Drukarnia Łódź", "Tipografia Brașov", "Τυπογραφείο Θεσσαλονίκης" and "Печатница
Пловдив": search "lodz", "brasov" and the Greek and Cyrillic words; open each card and profile; read their slugs.

## Boundaries
- **In:** font subsets beyond Latin-1 (`app/layout.tsx:19-35`; latin-ext, Greek and Cyrillic where the faces have them,
  and the approved fallback where they do not); `fold_text` (`0022_text_search.sql:37-40`) and the `0001_baseline.sql:360`
  folding keeping Unicode letters; `name_key` recomputed where it changes; transliterated slugs for nominations
  (`0012_nomination_review.sql:121-123`) and places (GeoNames ASCII names); `lib/og/image.tsx:683` wrapping long names.
- **Out:** interface translations; right-to-left scripts (out of scope with their countries).

## Owner blockers
- Typeface coverage: if Space Grotesk has no Greek or Cyrillic, which face shows those headings (brand decision).

## Acceptance criteria
- [ ] `name_key` is unchanged for a corpus of existing Latin names, so order and cursors do not move.
- [ ] The four demo names are found by their accent-free or native spellings, and order by name as letters.
- [ ] A nomination named only in Greek or Cyrillic gets a transliterated slug, never `shop`.
- [ ] The demo names render in the brand faces or the approved fallback at the five widths (screenshots); `pnpm budget`
      passes with the added subsets.
- [ ] A long name ("Llanfairpwllgwyngyll") stays inside the link preview's plate.

## Verification
- `pnpm test:integration` (text search, nominations, duplicates); `pnpm test:e2e` (search, profile, OG); `pnpm budget`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
