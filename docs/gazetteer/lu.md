# Luxembourg (LU): gazetteer sources

Geo-expansion ticket 04 (ADR-0012 §3, D-084 §3), Wave 1. **State (2026-11-30): not loaded anywhere.** The loader and
its fixture extract are tested locally; the first dry run on real sources runs on GitHub once
`.github/workflows/gazetteer.yml` is on `main`. Manifest: `scripts/gazetteer/sources.json`, country `LU`.

| Item | Luxembourg |
|---|---|
| **Places: source and licence** | GeoNames, `LU.zip` and `alternatenames/LU.zip`, plus `admin1CodesASCII.txt`. CC BY 4.0 ([dump readme](https://download.geonames.org/export/dump/readme.txt), read 2026-11-30). |
| **Postal codes: source and licence** | GeoNames postal codes, `zip/LU.zip` (44K on 2026-11-30), CC BY 4.0 ([zip readme](https://download.geonames.org/export/zip/readme.txt)). The manifest removes an `L-` prefix; **unverified** whether the file writes codes as `L-1009` or `1009` (either is stored as `1009`, the form LU's rule reads). |
| **Boundary** | Natural Earth Admin 0 Countries 1:10m, 5.1.2, feature `ADM0_A3 = LUX` (one map unit). Public domain. |
| **Land area: source and licence** | Administration du cadastre et de la topographie (ACT), "Limites administratives du Grand-Duché de Luxembourg" on data.public.lu, resource "Liste des communes, cantons, districts… en .csv - 2023" (6,266 bytes, of 2024-07-09): "La liste contient aussi le code LAU2 des communes ainsi que leur surface géométrique" ([dataset](https://data.public.lu/fr/datasets/limites-administratives-du-grand-duche-de-luxembourg/), licence shown there: CC0, read 2026-11-30). **Unverified:** the column names, the unit and whether the area is land or total ("géométrique" suggests the whole polygon). STATEC's own area table (A1106) is XLSX and dates from 2017 (102 communes then), so it is not used. |
| **Version and checksum** | GeoNames: daily export, **not pinned yet** (listing of 2026-11-30: `LU.zip` 53K, `alternatenames/LU.zip` 79K). Natural Earth: pinned as for Belgium. ACT CSV: **not pinned yet**. |
| **Entity type** | The commune: GeoNames feature `ADM2` (Luxembourg City: "Ville de Luxembourg", ADM2 `0304`, 2960317, under canton `LU`; [geonames.org/2960316](https://www.geonames.org/2960316), read 2026-11-30). The manifest removes "Ville de " and "Commune de ". **Unverified:** whether GeoNames' commune code is the LAU2 code ACT lists (one LAU list gave 0304 to Luxembourg City, an older one to Esch-sur-Alzette); the dry run leaves out, and lists, every commune it cannot join. |
| **Administrative hierarchy** | Canton (admin1, the 12 ISO 3166-2 codes: CA, CL, DI, EC, ES, GR, LU, ME, RD, RM, VD, WI; the districts ended in 2015) → commune. The canton is the place's `region`. Official languages fr, de and lb (fr first: GeoNames' own names are French). |
| **Place coverage and missing entries** | All ADM2 communes in GeoNames' file (100 since 2023, expected). |
| **Postal-code coverage** | Joined by the commune's code in the postal file's `admin code2` column: **unverified**; the dry run reports unmatched and refused rows. |
| **Reference-point provenance** | The town of the commune's name (Luxembourg: `PPLC`), else its seat, else the commune's own point. |
| **Land-area provenance** | ACT's commune list, joined by LAU2 code (to be confirmed by the first dry run). |
| **Known limitations** | `L-1009` typed by a visitor is not read as a code yet (docs/GAZETTEER.md); the loader stores `1009`. |
| **Required attribution** | GeoNames (link, CC BY 4.0, changed); ACT credited though CC0 asks for nothing; Natural Earth credited anyway. |
