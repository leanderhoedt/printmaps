# 11: Wave 2: United States ready

**Wave:** 2 · Priority markets · **Size:** M
**Status:** needs-triage
**Blocked by:** 05 (Wave 1 validated), 18 (Map reaches every country). No European country is a blocker (D-084 §1).
**Sources:** ADR-0012 §2, §3, §6, §8, §11, §12 · D-084 §1, §2, §3, §6, §8, §14 · ADR-0005 (land area) · FR-054

**What to build:** The United States, with Alaska and Hawaii, becomes geographically ready: its places (incorporated
places and census-designated places), ZIP codes under the `review` rule (a ZIP code can differ from municipal boundaries,
so an unconfirmed association warns the editor instead of refusing), its polygon, miles, regions in addresses, and its
documentation. Publication stays a separate, later act.

**Demo:** Labelled fixtures in Portland (Oregon), Portland (Maine), Anchorage and Honolulu: "Portland" gives two
labelled suggestions; `04101` finds Portland, Maine; `97201-1234` is accepted; a ZIP the gazetteer does not link to the
place is accepted with a review warning; distances show in miles; each fixture shop is nominated, published (on a local database, at `test`)
and claimed.

## Boundaries
- **In:** the US `countries` row; the load (land areas from an official open source, its terms verified first);
  `docs/gazetteer/us.md`; Alaska, Hawaii and the Aleutians across the antimeridian on the map; evidence guidance (state
  business filings) in CLAIM-EVIDENCE; the review-capacity record for the US; counsel's questions for the US (ADR-0012
  §11) handed over.
- **Out:** PR and VI (Wave 4, unless the owner opens them with the US); `public` on production (the owner, after D-009,
  D-010, the launch gates, counsel and review capacity); any production load (approved separately).

## Owner blockers
- Counsel's review for the US (state privacy laws) before `public`; D-010.
- Verification of the land-area source (ADR-0012 "Still open").

## Acceptance criteria
- [ ] The load report lists places loaded and left out with reasons; very large places are named (D-028 distances there
      are very approximate).
- [ ] ZIP and ZIP+4 formats accepted, clear invalid formats refused, unconfirmed associations warned (tests).
- [ ] The demo journeys pass in `@journey` e2e specs on Chrome, WebKit and Firefox.
- [ ] No copy names the United States until it has published listings.

## Verification
- The loader's dry-run report; `pnpm test:integration`, `pnpm test:e2e`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** new for D-084 §1 (the US opens on its own); replaces the US part of the former 13 "Wave 3: US and
  Canada".
