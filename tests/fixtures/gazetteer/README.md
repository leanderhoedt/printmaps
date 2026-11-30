# Gazetteer fixture extract (labelled, local only)

Geo-expansion ticket 04. A small extract in the real formats of the gazetteer loader's sources, written by hand (never
downloaded) for `tests/unit/gazetteer-plan.test.ts`, `tests/integration/gazetteer-loader.test.ts` and the demo in
docs/GAZETTEER.md. `manifest.json` pins every file's sha256: change a file and its checksum together, or the loader
refuses it. The files are outside Prettier (`.prettierignore`) so their bytes stay as pinned. Its sources are named
"Fixture …", the loader refuses to load it anywhere but a local database, and `pnpm data:guard` reports its places.

| Files | Format | What is real |
|---|---|---|
| `geonames/{BE,NL,LU}.txt` | GeoNames' `geoname` table (19 tab-separated columns) | Names, admin codes (NIS, CBS, canton), feature codes and the ids 2797656/2797657 (Gent), 2759793/2759794 (Amsterdam), 2745912 (Utrecht), 2791537 (Mechelen), 2790471 (Mons), 2799369 (Eupen), 2960316/2960317 (Luxembourg), 3337388 are GeoNames' own (geonames.org pages, 2026-11-30). Ids starting with 9 are invented (no such GeoNames id). Points and populations are approximate. |
| Naming cases (2026-11-30) | Rows in the same formats | Gemeente Nijkerk (2750064), labelled "Hoogland Municipality" in English as GeoNames does, and the village Hoogland (2753686) in Amersfoort; Den Haag, whose town is "The Hague" (2747373, seat of government) with a decoy seat code elsewhere; Utrecht's "Utrecht Municipality"; "Canton de Clervaux" with "Gemeng Klierf" and "Kanton Clervaux" (Luxembourg, real ACT row 0501). Ids starting with 9 are invented. |
| Official-name cases (2026-11-30) | CBS answer with `Gemeentenaam_1`, padded like CBS's | CBS's names ("Bergen (L.)", "'s-Gravenhage" verified); Hoevelaken (2753987), a village of Nijkerk, with postal rows without admin2 (stale codes) and "1860 Bergen", a name of two towns that only the row's admin1 tells apart; Luxembourg's town with a description ("Luxembourg, chef-lieu de canton.") and an administrative form ("Gemeng Lëtzebuerg") among its alternates; Mechelen's English name marked preferred. The manifest's `nameEn` keeps "'s-Gravenhage" for GM0518 (a decision rejecting "The Hague", so apply can run). |
| `geonames/alternatenames/*.txt` | GeoNames' alternateNamesV2 (10 columns) | Exonyms and official names are public facts; ids are invented. |
| `geonames/zip/*.txt` | GeoNames' postal codes (12 columns) | Codes are public facts. Which column holds the municipality's code is the manifest's assumption, to be confirmed by the first dry run on real files. `L-999` is a deliberately broken row (refused). |
| `geonames/admin1CodesASCII.txt` | GeoNames' admin1 codes | Codes and names as on geonames.org; LU.ES's id is invented. |
| `naturalearth/*.geojson` | Natural Earth admin-0 GeoJSON | Belgium is migration 0002's Natural Earth 1:10m polygon (5.1.2, rounded). The Netherlands, its Caribbean square and Luxembourg are rough hand-drawn outlines, not Natural Earth's. |
| `landarea/be-statbel.csv` | A stand-in CSV for Statbel (its real file is not verified) | Areas are rounded public figures; Lontzen is left out on purpose (no land area). |
| `landarea/nl-cbs-86165NED.json` | CBS's OData answer as verified 2026-11-30 (`WijkenEnBuurten` key padded with spaces, hectares) | Areas are rounded public figures, not CBS's current ones. |
| `landarea/lu-act.csv` | ACT's commune list as verified 2026-11-30 (byte-order mark, CRLF, m²) | Luxembourg's and Esch-sur-Alzette's real rows. Esch's code is its real LAU2 code, 0204, in `geonames/LU.txt` too. |

Credit: names and codes in GeoNames' format follow GeoNames (geonames.org, CC BY 4.0); areas follow Statbel (CC BY
4.0), CBS (CC BY 4.0) and ACT (CC0); Belgium's outline is made with Natural Earth (public domain). Written for tests
only; never load it into a hosted database.
