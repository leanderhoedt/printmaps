# Place gazetteer: sources, fixtures and the update procedure

FR-054, ADR-0005, D-009, ticket 05. The gazetteer is the `places` table. Every place a user searches for or a shop references is a row there. `coverage_areas` holds the boundary of each country where shops may have a map point.

## What a place holds

| Column | Meaning |
|---|---|
| `slug` | Canonical id in URLs (`ghent`). Permanent: a rename keeps it |
| `country` | ISO 3166-1 alpha-2 (`BE`, `NL`, `LU`) |
| `region`, `province` | English names; empty where the level does not exist (Brussels has no province, the Netherlands no region) |
| `municipality` | Official municipality name, in its official language or languages |
| `name_en` | English name or exonym, shown in the English interface |
| `name_nl`, `name_fr`, `name_de` | Official names only, in the municipality's official languages. At least one is required |
| `aliases` | Exonyms and other names people search with (`Gand`, `Luik`, `Lüttich`) |
| `postal_codes` | Four digits each: BE and LU codes, and the digits of an NL code (`3011` for `3011 AB`). A code that serves several municipalities is listed on each of them (Brussels and Ixelles both list 1050) |
| `reference_point` | The documented town-centre point; the source's centroid only when it has none (ADR-0005). City-level listings use it |
| `land_area_km2` | Land area, > 0 (constraint). D-028 distance uses it |
| `source_id` | The `sources` row: name, licence, version, attribution, origin URL |

## Local fixtures

`db/seed.sql` loads five labelled fixture places for local development and tests: Ghent, Antwerp, Brussels, Liège and Rotterdam.
- The source is "Fixture gazetteer (labelled, local only)", version `fixture-2026-10-31`.
- The names, official languages and postal codes are public facts.
- The reference points are approximate town-centre squares.
- The land areas are the documented fixture values (TEST-SEAMS §2). Rotterdam's is approximate, land without water.
- Rotterdam lists only a subset of its postal codes.
- Seeds run only on a local `pnpm db:reset`, which refuses any database that is not local (`scripts/db.ts`). Never load `db/seed.sql` into a hosted database or a Neon branch: it holds the fixtures and fixture accounts. `pnpm data:guard` reports them anywhere outside the local demo (ticket 06).

## Coverage boundary

The pilot covers Belgium. Its boundary comes from Natural Earth Admin 0 Countries 1:10m, version 5.1.2, which is public domain ("Made with Natural Earth"). The migration `20261031160000_place_gazetteer.sql` loads it.
- The boundary is generalised, so the shop check allows 2 km. It catches swapped coordinates and points in another country, but not a point a few hundred metres over the border: Wattrelos (France, 0.6 km out) passes, and Halluin (France) even lies inside the generalised line. Roosendaal (NL, 6 km out) is rejected.
- Natural Earth 1:10m does not include the Baarle-Hertog enclaves, which lie 3.5 km outside the line: a shop there cannot have a map point until an official boundary is loaded. Until then, list it at city level without a point. Voeren lies 0.1 km outside, within the tolerance.
- To tighten the check, load an official boundary into `coverage_areas` with its own `sources` row, then lower the tolerance in `check_shop_place`.
- To cover a new country, add its boundary row. Until then, a shop in that country can be listed, but it cannot have a map point.

## Shop write validation

The trigger `shops_place_check` checks every insert and every change of the place, postal code or point. It rejects:
- a postal code that does not have the country's format (BE `9000`, NL `3011 AB`) or is not one of the place's codes ("Postal code 2000 is not in Ghent."); a valid code is stored in that format;
- a point outside the coverage area of the place's country;
- swapped coordinates, with its own message ("Latitude and longitude look swapped: …").

Imports (ticket 36) and the editor forms show these messages as they are.

## Ambiguous names

- **Brussels** can mean the City of Brussels (the place `brussels`; postal codes 1000, 1020, 1120, 1130, and 1040 and 1050 shared with neighbours) or the Brussels-Capital Region of 19 municipalities. The region is not a place. Searches for the other 18 municipalities need their own rows from the licensed gazetteer.
- **One name, several places:** for example, "Bergen" is the Dutch name of Mons (BE) and also a municipality name in the Netherlands. Place resolution (`lib/places.ts`) never picks one: it returns every matching place as a suggestion.
- **Exonyms** (`Gand`, `Anvers`, `Luik`) are aliases, not official names.
- **Accents and punctuation** are ignored when matching: `Liege` finds Liège, `sint niklaas` finds Sint-Niklaas.
- **Postal codes across countries:** BE and NL four-digit codes overlap (3012 is Wilsele in Leuven and a Rotterdam code). Resolution compares the four digits only, so a code that serves places in two countries returns suggestions. Luxembourg's `L-1009` form is not recognised yet; search tickets (19) refine both.
- **Collisions with the taxonomy:** a place name or alias that equals a taxonomy label or alias makes `pnpm content:sync` fail (FR-037). Resolve it by removing the alias on one side.

## Update procedure (production)

Production needs a licensed gazetteer source (D-009, owner input). Until then, there is no production gazetteer and no import code; this procedure is the contract for that ticket.
1. **Record the source.** Insert a `sources` row with the name, the licence, the exact version or release date, the attribution text and the origin URL. Keep the source files with their checksum outside the repository, and note where in the lane log.
2. **Map the fields** to the table above.
   - Take official names only in the municipality's official languages; exonyms become aliases.
   - Take the reference point from the source's documented town centre.
   - Take the land area in km².
   - Each slug is ASCII, lowercase and hyphenated. Existing slugs never change.
3. **Load it in one transaction** as an upsert by slug, and record the new `source_id`. Never delete a place that a shop references. Mark a place retired in the lane log, then merge or move its shops first.
4. **Check before commit:**
   - every constraint passes (land area > 0, official name, postal-code format, slug);
   - every existing shop still passes `shops_place_check`, for example `update public.shops set place_id = place_id` inside the transaction;
   - every place's source has a licence, a version and an attribution, and every reference point lies in its country's coverage area (when the country is covered) and is not swapped;
   - no place references the fixture source (`Fixture gazetteer (labelled, local only)`);
   - `pnpm content:sync` reports no alias collision;
   - the resolution table test passes.
5. **Review and log.** Use a reviewed lane with the migration or load script, record it in LANE-LOG with source, version, licence and row counts, and update STATUS.
6. **Attribution:** show the source's required attribution wherever its licence asks (methodology page and the map attribution). An OpenStreetMap source (`source_type = 'osm'`) also needs the credit on the link previews' plate; `pnpm data:guard` fails until it is shown (`osmCreditProblems`, docs/review/evidence/42-og/COMPARISON.md).
7. **Updates** repeat steps 1–5 with the new version. A changed land area or reference point changes D-028 distances, so run the ranking tests too.
