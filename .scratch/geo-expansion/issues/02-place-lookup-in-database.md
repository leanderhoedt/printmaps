# 02: Places resolve in the database, not in memory

**Wave:** 0 · International foundation · **Size:** L
**Status:** ready-for-agent
**Blocked by:** none. Coordinate with 01 (Workstream A, D-084 §16): agree migration numbers and the order first.
**Sources:** ADR-0012 §5, §6, Consequences · D-084 §5 ("Search requirements"), §15 · FR-054.2 · FR-006 · FR-039 · FR-037
· `lib/places.ts:57` (the linear-scan ponytail note)

**What to build:** Search, suggestions, the shops API, nominations, CSV imports and place pages resolve a slug, name,
alias or postal code with indexed SQL. Today every server instance loads the whole `places` table and scans it
(`lib/gazetteer.ts:7-11`, cached in `lib/discovery/search.ts:59-66` and `lib/nominations.ts:90-97`), and every
`/places` request loads all places of its country (`lib/place-pages.ts:19-22`, `proxy.ts:141-143`). Every current URL
and search result stays the same, and Unicode names and accents work.

**Demo:** Run the place table test; load the generated, labelled 250,000-place synthetic benchmark into the local
database (never committed as real data, never loaded into a hosted database) and show its report: timings, query plans,
database and index sizes.

## Boundaries
- **In:** one SQL lookup with today's rules (one exact match: that place; several: suggestions; a name's start:
  suggestions; a postal code: by its key), granted to `atlas_public` as a function only; the indexes it needs; the
  TypeScript `normalize` and the SQL folding proven equal by a shared table, Unicode letters kept (`Liège`, `Łódź`,
  `Θεσσαλονίκη`, `Пловдив`); every caller of `readGazetteer`, `findPlace`, `resolvePlace` and `exactPlaces` moved to it;
  `pnpm content:sync`'s alias check in SQL; the benchmark generator and its report.
- **Out:** labelled suggestions, the search country and new columns (03); real places (04); shop-name folding (07).

## Acceptance criteria
- [ ] Every current URL and search behaviour is unchanged: Ghent, Gent and Gand (and `9000`) → ghent; Bruxelles,
      Brussel, Brussels (and `1000`) → brussels; Bergen → suggestions only; `Liege` and `sint niklaas` match;
      `/places/be/gent` → 308 to `/places/be/ghent`.
- [ ] Unicode names and accents resolve with or without their marks (table test, Latin, Greek, Cyrillic).
- [ ] No server path reads the whole gazetteer; `readGazetteer` is gone; a place page or its redirect reads one place.
- [ ] Queries are indexed: the test asserts the plans (EXPLAIN) for each case below.
- [ ] The 250,000-place benchmark measures, and the report records: name and alias lookups, prefix suggestions, postal
      searches, a nomination, a CSV import validation of 5,000 rows, place pages, and concurrent requests (p50 and p95),
      plus the database size and the size of each new index.
- [ ] `pnpm content:sync` still fails when a taxonomy alias equals a place name ("Gand").
- [ ] pgTAP: `atlas_public` gains execute on the lookup and nothing else.

## Verification
- Unit tests for normalisation; `pnpm test:integration` (gazetteer, discovery, nominations, imports, taxonomy sync);
  `pnpm test:e2e` (search, places, add-shop); the benchmark report linked under `## Comments`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** updated for D-084 §5 (search requirements, the benchmark's cases and measurements);
  `ready-for-agent` by the owner's §5.
