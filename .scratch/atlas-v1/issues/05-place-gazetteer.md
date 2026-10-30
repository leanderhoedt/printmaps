# 05: Place gazetteer, place parsing and shop place validation

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** ready-for-agent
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
- [ ] Table test: Gent/Gand/Ghent/9000 → ghent; Bruxelles/Brussel/Brussels/1000 → brussels; ambiguous input → suggestions, no automatic match.
- [ ] A shop write with a mismatched postcode, a point outside BE or swapped coordinates is rejected; the swapped case says so.
- [ ] Land area must be > 0 (constraint).
- [ ] `content:sync` fails when a taxonomy alias equals a place alias (test).
- [ ] An NL place fits the schema unchanged (test).
- [ ] The update procedure (source, version, attribution) is documented.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- Unit tests for the parser table; integration tests for constraints and the sync collision.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
