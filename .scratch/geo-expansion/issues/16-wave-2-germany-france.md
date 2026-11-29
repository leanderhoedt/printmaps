# 16: Wave 2: Germany and France ready

**Wave:** 2 · Priority markets · **Size:** M
**Status:** needs-triage
**Blocked by:** 05 (Wave 1 validated), 18 (Map reaches every country)
**Sources:** ADR-0012 §2, §3, §6, §12 · D-084 §1, §3, §6 · FR-054

**What to build:** Germany (Gemeinden) and France (communes) become geographically ready, each on its own: places with
official names and land areas, five-digit postal codes under the rule their load report supports (`review` unless the
source confirms codes at the place level; a code can serve several municipalities), polygons, kilometres, and their
documentation. Either country can open without the other.

**Demo:** Labelled fixtures in Köln, München, Lyon and Saint-Étienne: "Cologne" and "Koeln" find Köln; "Saint Etienne"
finds Saint-Étienne; `69002` and `50667` resolve within their countries; names with ß and œ render in the brand faces;
each fixture shop is nominated, published (on a local database, at `test`) and claimed.

## Boundaries
- **In:** the DE and FR `countries` rows; the loads (land areas from official open sources, terms verified first);
  `docs/gazetteer/de.md`, `fr.md`; France's overseas regions left to Wave 4 and their territory mapping verified;
  evidence guidance (Handelsregister, SIRENE and others) in CLAIM-EVIDENCE; the review-capacity records (German, French).
- **Out:** `public` on production; any production load; interface translations.

## Owner blockers
- D-010 (both are under the GDPR baseline); verification of the land-area sources.

## Acceptance criteria
- [ ] Each load report lists places loaded and left out; communes or Gemeinden without a land area stay unavailable and
      do not block the others.
- [ ] Exonyms and accent-free spellings resolve; postal codes behave per each country's rule (tests).
- [ ] If the brand subsets cannot render a name (œ, for example), ticket 07's font part comes first; otherwise noted
      as checked.
- [ ] The demo journeys pass in `@journey` e2e specs.
- [ ] No copy names Germany or France until it has published listings.

## Verification
- The loader's dry-run reports; `pnpm test:integration`, `pnpm test:e2e`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** new for D-084 §1 (Germany and France are priority markets, each opening independently).
