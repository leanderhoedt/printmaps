# 07: Names in every European script

**Wave:** 3 · Remaining Europe (prerequisite) · **Size:** M
**Status:** needs-triage
**Blocked by:** 03 (Same-named places)
**Sources:** ADR-0012 §5, §9 · D-084 §9 · FR-006 · FR-011 (name order) · docs/02-BRAND-SYSTEM.md (typography) ·
DESIGN-TOKENS · JS and asset budget (docs/06)

**What to build:** Shop names in extended Latin (Polish, Czech, Romanian, Croatian, Hungarian, Maltese), Greek and
Cyrillic show in the brand typefaces or an approved fallback, are found by search with or without their accents, sort as
letters, and get readable ASCII slugs. (Place names already resolve in Unicode after 02.)

**Demo:** Labelled fixture shops "Drukarnia Łódź", "Tipografia Brașov", "Τυπογραφείο Θεσσαλονίκης" and "Печатница
Пловдив": search "lodz", "brasov" and the Greek and Cyrillic words; open each card and profile; read their slugs.

## Boundaries
- **In:** font subsets beyond Latin-1 (`app/layout.tsx:19-35`); for Greek and Cyrillic, where a brand face lacks the
  glyphs, a compatible fallback chosen after a visual comparison (rendered samples side by side, light and dark, at the
  five widths) that the owner sees before it is final; `fold_text` (`0022_text_search.sql:37-40`) and
  `0001_baseline.sql:360` keeping Unicode letters, `name_key` recomputed only where it changes; transliterated slugs for
  nominations (`0012_nomination_review.sql:121-123`); `lib/og/image.tsx:683` wrapping long names.
- **Out:** interface translations; right-to-left scripts.

## Owner blockers
- The fallback typeface, after the visual comparison.

## Acceptance criteria
- [ ] `name_key` is unchanged for a corpus of existing Latin names, so order and cursors do not move.
- [ ] The four demo names are found by their accent-free or native spellings and order by name as letters.
- [ ] A nomination named only in Greek or Cyrillic gets a transliterated slug, never `shop`.
- [ ] The visual comparison is linked under `## Comments` before the fallback is merged; `pnpm budget` passes.
- [ ] A long name ("Llanfairpwllgwyngyll") stays inside the link preview's plate.

## Verification
- `pnpm test:integration` (text search, nominations, duplicates); `pnpm test:e2e` (search, profile, OG); `pnpm budget`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** placed before Wave 3 and updated for D-084 §9 (fallback after a visual comparison). If France (16)
  shows names the current subsets cannot render, its font part moves earlier.
