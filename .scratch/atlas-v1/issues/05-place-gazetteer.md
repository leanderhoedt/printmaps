# 05: Place gazetteer, place parsing and shop place validation

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** done
**Blocked by:** 03 (Taxonomy sync)
**Sources:** FR-054 (1–5), FR-037 (alias collision) · ADR-0005 (reference point, land area) · D-028 · TEST-SEAMS S1 (place parsing), S10 · spec §0.3 (NL/LU without schema change)

**What to build:** Every place users search for or shops reference comes from an authoritative gazetteer with aliases, postcodes, a public reference point and land area. "Gent", "Gand", "Ghent" and "9000" all mean Ghent, and impossible shop locations are rejected with clear messages.

**Demo:** Run the place-resolution table test; try to save a shop with swapped coordinates and read the message.

## Boundaries
- **In:** `places` per FR-054 (country, region, province, municipality, official nl/fr/de names, English exonym, aliases, postcodes, reference point, land area > 0, canonical slug, source) with licence, version and attribution in `sources`; a labelled public-domain fixture city set (Ghent, Antwerp, Brussels, Liège, Rotterdam) with the documented fixture land areas; place resolution (name, alias, postcode; ambiguous input returns suggestions, never an automatic match); database-enforced shop write validation (postcode must match the place, point inside the coverage countries with the pilot BE polygon, swapped latitude/longitude detected with a clear message); `content:sync` fails on taxonomy/place alias collisions; a documented, versioned update procedure.
- **Out:** The licensed production gazetteer import (procedure only until D-009), search UI (08).

## Owner blockers
- Production only: a licensed gazetteer source for production (D-009); fixtures stay labelled public-domain data. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [x] Table test: Gent/Gand/Ghent/9000 → ghent; Bruxelles/Brussel/Brussels/1000 → brussels; ambiguous input → suggestions, no automatic match.
- [x] A shop write with a mismatched postcode, a point outside BE or swapped coordinates is rejected; the swapped case says so.
- [x] Land area must be > 0 (constraint).
- [x] `content:sync` fails when a taxonomy alias equals a place alias (test).
- [x] An NL place fits the schema unchanged (test).
- [x] The update procedure (source, version, attribution) is documented.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- Unit tests for the parser table; integration tests for constraints and the sync collision.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

- **Lane `t05-place-gazetteer` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion:**
  - **Schema (FR-054.1):** migration `20261031160000_place_gazetteer.sql`.
    - `places` gains region, province, municipality, official names (nl/fr/de, in the municipality's official languages; exonyms are aliases) and aliases.
    - Constraints: postal codes as four digits, a slug format, at least one official name; land area > 0 was already enforced (ticket 01).
    - `sources` gains `version`.
    - Fixtures in `supabase/seed.sql`: Ghent, Antwerp, Brussels, Liège, Rotterdam, under the labelled source "Fixture gazetteer (labelled, local only)", version `fixture-2026-10-31`. Only facts are used: names, official languages, postal codes, approximate town-centre points, and the TEST-SEAMS land areas.
  - **Table test (FR-054.2):** `lib/places.ts` `resolvePlace`.
    - It ignores case, accents and punctuation, and matches NL postal codes by their digits.
    - Input that fits several places, or only the start of names, returns suggestions and never a match.
    - Tests: `tests/integration/gazetteer.test.ts` runs Gent/Gand/Ghent/9000 → ghent and Bruxelles/Brussel/Brussels/1000 → brussels against the seeded fixtures. `tests/unit/places.test.ts` covers "Bergen" (Mons and an NL municipality) → suggestions only.
  - **Shop writes (FR-054.3):** the trigger `shops_place_check` rejects:
    - a postal code without its country's format (`90001`, `B-9000`, `9000 AB` for a BE place) or of another place ("Postal code 2000 is not in Ghent."); a valid code is stored in its format (`9000`, `3011 AB`);
    - a point outside the coverage area of the place's country;
    - swapped coordinates ("Latitude and longitude look swapped: …").
    - A shop in a country outside the coverage list can be listed, but without a point.
    - The BE boundary is Natural Earth 1:10m v5.1.2 (public domain) in `coverage_areas`, with a 2 km tolerance for the generalised line, tested at the border: Wattrelos (FR, 0.6 km) passes, Roosendaal (NL, 6 km) does not. Insert and update are both tested.
    - A stored point is never echoed to a writer who did not send it; an unknown place is left to the foreign key.
  - **Land area > 0:** constraint, tested, with the other place constraints (official name, postal-code format), each named in its test.
  - **Alias collision (FR-037, FR-054.4):** `pnpm content:sync` reads the places and fails when a taxonomy label or alias, or a group label, is also a place name ("Gand" on a term → fails, writes nothing). Test in `tests/integration/taxonomy-sync.test.ts`. The real content has no collision with the fixtures.
  - **NL place:** Rotterdam (NL, South Holland, no region) fits unchanged. Tested.
  - **Update procedure:** `docs/GAZETTEER.md` covers fields, fixtures, coverage boundary, ambiguous names (Brussels City vs Region, Bergen, exonyms) and the versioned procedure for the licensed source.
  - **Migration, RLS, access:**
    - The rollback is documented, and its SQL was dry-run in a rolled-back transaction.
    - `coverage_areas` has RLS and no grant.
    - The trigger runs with the writer's rights: no security definer, because postgres bypasses RLS (D-034).
    - pgTAP updates the column allowlist for the new `places` columns. No new view, so no new projection test.
    - Hand-off in ticket 10: editors need SELECT on `coverage_areas`.
- **Not done (owner input):** the licensed production gazetteer (D-009). It follows `docs/GAZETTEER.md`.
- **Hand-offs:** ticket 06 (the production guard also rejects fixture places), ticket 10 (editors need SELECT on `coverage_areas`), ticket 19 (cross-country postal codes, LU `L-1234`).
- **FR states:**
  - FR-054 done for the schema, resolution, validation, collision check and procedure. Production data is blocked on D-009.
  - FR-037 collision part done.
