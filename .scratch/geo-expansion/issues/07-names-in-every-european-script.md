# 07: Names in every European script

**Wave:** 3 · Remaining Europe (prerequisite) · **Size:** M
**Status:** ready-for-human (landed on lane `geo-07-european-scripts`; the Greek/Cyrillic fallback waits on lane `geo-07-greek-cyrillic-fallback`, unapplied, for the owner's choice)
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
- [x] `name_key` is unchanged for a corpus of existing Latin names, so order and cursors do not move.
- [x] The four demo names are found by their accent-free or native spellings and order by name as letters.
- [x] A nomination named only in Greek or Cyrillic gets a transliterated slug, never `shop`.
- [x] The visual comparison is linked under `## Comments` before the fallback is merged; `pnpm budget` passes.
- [x] A long name ("Llanfairpwllgwyngyll") stays inside the link preview's plate.

## Verification
- `pnpm test:integration` (text search, nominations, duplicates); `pnpm test:e2e` (search, profile, OG); `pnpm budget`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** placed before Wave 3 and updated for D-084 §9 (fallback after a visual comparison). If France (16)
  shows names the current subsets cannot render, its font part moves earlier.
- **2026-12-01, implementation** (lane `geo-07-european-scripts`; not landed, no `/code-review` yet).
  - **Owner choice:** the fallback for Greek and Cyrillic headings and Greek labels. Comparison (Arial today, IBM Plex
    Sans, Manrope, Geologica; light and dark at 1440, 1280, 768, 390 and 360; licences):
    [`docs/review/evidence/geo-07-typeface/README.md`](../../../docs/review/evidence/geo-07-typeface/README.md).
    Recommended: IBM Plex Sans. Its code is on lane `geo-07-greek-cyrillic-fallback`, held until the owner chooses; it
    is not on this lane.
  - **Brand faces:** extended Latin in all three. IBM Plex Sans has Greek and Cyrillic, IBM Plex Mono has Cyrillic:
    their own subsets are added (`app/fonts.css`, downloaded only when used). Space Grotesk has neither Greek nor
    Cyrillic, Plex Mono no Greek.
  - **Built:** migration `0057_european_scripts.sql` (`fold_text` keeps Greek and Cyrillic; `slug_base` transliterates
    for nominations, renames and imports; existing slugs untouched); the page cursor carries non-Latin name keys
    (`lib/discovery/query.ts`: `btoa` throws on them, so without this a result page ending on such a name would fail); link
    previews get Space Grotesk's extended Latin, a two-line ellipsis on shop names and whole descenders
    (`lib/og/image.tsx`).
  - **`name_key` (AC1):** `db/tests/fold_text.test.sql` compares it with 0022's expression over Latin names (composed
    and decomposed) and every Latin character; `tests/unit/discovery-query.test.ts` (an old cursor is the same text).
  - **Found and ordered (AC2):** `tests/integration/european-scripts.test.ts` (own and accent-free spellings; name
    order Latin, Greek, Cyrillic, page by page through the cursor, "Łódź" before "Lublin"; the duplicate hint);
    `tests/e2e/european-scripts-publishing.spec.ts` (the demo at 1440 and 390: search, card, profile, slug; extended
    Latin headings drawn by Space Grotesk; Greek and Cyrillic text subsets load; previews 200).
  - **Slugs (AC3):** integration above and the pgTAP file (every Greek and Cyrillic letter transliterates):
    `ektyposeis-patras`, `pechatnitsa-varna`, `typografeio-thessalonikis`, `drukarnia-lodz`.
  - **Comparison and budget (AC4):** linked above; the fallback is not merged; `pnpm budget` 0.
  - **Long name (AC5):** `tests/integration/og-european-names.test.ts` (inside the plate, whole, nothing fetched);
    [preview renders](../../../docs/review/evidence/geo-07-european-scripts/og-long-and-european-names.png).
  - **Commands:** `pnpm check` 0. `pnpm test:db` 0 (12 files, 124 tests). `pnpm test:integration` 1: 587 passed, 9
    skipped; the one failing file is `claim-documents` (ClamAV, known). e2e explore, unified-search, shop-profile,
    profile, og, design-system, results-first at 1440 and 390 light: 0 (96 passed, 24 skipped). The same without
    results-first at 1440 and 390 dark, 360, 768 and 1280 light: 1 (175 passed, 99 skipped; the no-JavaScript scope
    test in `explore.spec.ts` matched its link twice at 1440 dark, and passed with the spec rerun alone: exit 0). The
    new spec (`publishing`, `--no-deps`) 0 (3 passed). `pnpm build` 0, `pnpm budget` 0.
  - **Not tested:** WebKit and Firefox; the whole e2e suite.
  - **Follow-ups, before the countries that write these open:**
    - Name order is by code point (`collate "C"`): Ukrainian and Serbian letters (є, і, ї, ђ, љ, њ …) sort after я.
    - The duplicate check does not handle Greek or Cyrillic legal forms (ΑΕ, ΕΠΕ, ООД, ЕООД).
  - **Open point:** transliteration is one table for all Cyrillic languages (Bulgarian values), so Ukrainian г reads g.
- **2026-12-01, review** (both reviews: no blockers; same lane): `0058_slug_grave_letters.sql` adds ѐ and ѝ to
  `slug_base`, which dropped them (pgTAP, red before it); search assertions with and without accents for ő, ű, đ, ħ, ġ,
  ż, the Greek dialytika, ё and й (`tests/integration/european-scripts.test.ts`). `pnpm check` 0, `pnpm test:db` 0,
  integration european-scripts, discovery, unified-search and duplicates 0.
