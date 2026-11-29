# 02: Places resolve in the database, not in memory

**Wave:** 0 · Groundwork · **Size:** L
**Status:** needs-triage
**Blocked by:** none
**Sources:** ADR-0012 "Consequences" · FR-054.2 · FR-006 · FR-039 · FR-037 (alias collisions) · `lib/places.ts:57` (the
linear-scan ponytail note)

**What to build:** Search, suggestions, the shops API, nominations, imports and place pages resolve a slug, name, alias
or postal code with an indexed SQL lookup. Today every server instance loads the whole `places` table and scans it
(`lib/gazetteer.ts:7-11`, cached in `lib/discovery/search.ts:59-66` and `lib/nominations.ts:90-97`), and every
`/places` request loads all places of its country (`lib/place-pages.ts:19-22`, `proxy.ts:141-143`). That works for five
fixtures, not for hundreds of thousands of places. The answers stay the same.

**Demo:** Run the place-resolution table test; load a generated, labelled set of 250,000 synthetic places into the local
database (never committed as real data) and show a place search, a nomination and a place page answering with an index
(EXPLAIN in the test output).

## Boundaries
- **In:** one SQL lookup with today's rules (an exact match of one place: that place; several: suggestions; a name's
  start: suggestions; a postal code: by its key), granted to `atlas_public` only as a function; the indexes it needs; the
  TypeScript `normalize` and the SQL folding proven equal by a shared test table; every caller of `readGazetteer`,
  `findPlace`, `resolvePlace` and `exactPlaces` moved to it; `pnpm content:sync`'s alias-collision check run in SQL.
- **Out:** country context for postal codes, labelled suggestions and new columns (03); loading real places (04).

## Acceptance criteria
- [ ] Every current place test passes unchanged: Gent/Gand/Ghent/9000 → ghent, Bruxelles/Brussel/Brussels/1000 →
      brussels, Bergen → suggestions only, `Liege` and `sint niklaas` match.
- [ ] No server path reads the whole `places` table; `readGazetteer` is gone.
- [ ] With the 250,000 synthetic places, name and postal lookups use an index (asserted from EXPLAIN), and the search
      e2e specs stay within their current timings.
- [ ] A place page or its redirect reads one place, not a country.
- [ ] `pnpm content:sync` still fails when a taxonomy alias equals a place name ("Gand").
- [ ] pgTAP: `atlas_public` gains execute on the lookup and nothing else.

## Verification
- Unit tests for normalisation; `pnpm test:integration` (gazetteer, discovery, nominations, imports, taxonomy sync);
  `pnpm test:e2e` for search, places and add-shop.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
