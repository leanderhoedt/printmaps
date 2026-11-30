# Luxembourg (LU): gazetteer sources

Geo-expansion ticket 04 (ADR-0012 §3, D-084 §3), Wave 1. **State (2026-11-30): not loaded anywhere.** The first GitHub
dry run (run 46434046978) fetched GeoNames and Natural Earth; the land-area columns were guesses, now verified below. Manifest: `scripts/gazetteer/sources.json`, country `LU`.

| Item | Luxembourg |
|---|---|
| **Places: source and licence** | GeoNames, `LU.zip` and `alternatenames/LU.zip`, plus `admin1CodesASCII.txt`. CC BY 4.0 ([dump readme](https://download.geonames.org/export/dump/readme.txt), read 2026-11-30). |
| **Postal codes: source and licence** | GeoNames postal codes, `zip/LU.zip` (44K on 2026-11-30), CC BY 4.0 ([zip readme](https://download.geonames.org/export/zip/readme.txt)). The manifest removes an `L-` prefix; **unverified** whether the file writes codes as `L-1009` or `1009` (either is stored as `1009`, the form LU's rule reads). |
| **Boundary** | Natural Earth Admin 0 Countries 1:10m, 5.1.2 (`ne_10m_admin_0_countries.geojson`), feature `ADM0_A3 = LUX`: Luxembourg is one unit with no part overseas. It matched exactly one feature in the GitHub dry run of 2026-11-30 (run 46435454773). Public domain. |
| **Land area: source and licence** | Administration du cadastre et de la topographie (ACT), "Limites administratives du Grand-Duché de Luxembourg" on data.public.lu, resource "Liste des communes, cantons, districts… en .csv - 2023" (6,266 bytes, of 2024-07-09): "La liste contient aussi le code LAU2 des communes ainsi que leur surface géométrique" ([dataset](https://data.public.lu/fr/datasets/limites-administratives-du-grand-duche-de-luxembourg/), licence shown there: CC0, read 2026-11-30). **Verified 2026-11-30** (two HTTP range requests, the whole 6,266-byte file): UTF-8 with a byte-order mark, CRLF lines, comma-separated, no quoted fields; columns `COMMUNE`, `CODE_LAU2`, `SURFACE_GEOMETRIQUE_COMMUNE_[m2]`, `CANTON`, `DISTRICT`, `CIRCONSCRIPTION_ELECTORALE`, `ARRONDISSEMENT_JUDICIAIRE`; 100 communes, each code once. The area is the commune polygon's geometric area in m², so total area, water included (Luxembourg has little: the Upper Sûre lake is the largest). Luxembourg 0304: 51,736,603 m²; Esch-sur-Alzette 0204: 14,396,037 m². STATEC's own area table (A1106) is XLSX and dates from 2017 (102 communes then), so it is not used. |
| **Version and checksum** | GeoNames: daily export, **not pinned yet** (listing of 2026-11-30: `LU.zip` 53K, `alternatenames/LU.zip` 79K). Natural Earth: pinned as for Belgium. ACT CSV: **pinned**, `sha256:382df434bb103d72cde9ad227d4bcbd0518f4d8fddcdf7249a94b291897a52e0` (a dated resource URL, so the file should not change). |
| **Entity type** | The commune: GeoNames feature `ADM2` (Luxembourg City: "Ville de Luxembourg", ADM2 `0304`, 2960317, under canton `LU`; [geonames.org/2960316](https://www.geonames.org/2960316), read 2026-11-30). The manifest removes "Ville de " and "Commune de ". GeoNames' commune code is ACT's `CODE_LAU2`: GeoNames gives Luxembourg City `0304`, and ACT's list gives `0304` to Luxembourg (verified 2026-11-30); the codes are canton number and commune number (canton Esch-sur-Alzette `02`: Dudelange 0203, Esch-sur-Alzette 0204, Schifflange 0214). Other communes are joined the same way; the dry run leaves out, and lists, any commune it cannot join. |
| **Administrative hierarchy** | Canton (admin1, the 12 ISO 3166-2 codes: CA, CL, DI, EC, ES, GR, LU, ME, RD, RM, VD, WI; the districts ended in 2015) → commune. The canton is the place's `region`. Official languages fr, de and lb (fr first: GeoNames' own names are French). |
| **Place coverage and missing entries** | All ADM2 communes in GeoNames' file (100 since 2023, expected). |
| **Postal-code coverage** | Joined by the commune's code in the postal file's `admin code2` column: **unverified**; the dry run reports unmatched and refused rows. |
| **Reference-point provenance** | The town of the commune's name (Luxembourg: `PPLC`), else its seat, else the commune's own point. |
| **Land-area provenance** | ACT's commune list (2023, of 2024-07-09), joined by `CODE_LAU2` = GeoNames admin2 code; m² converted to km². |
| **Known limitations** | `L-1009` typed by a visitor is not read as a code yet (docs/GAZETTEER.md); the loader stores `1009`. |
| **Required attribution** | GeoNames (link, CC BY 4.0, changed); ACT credited though CC0 asks for nothing; Natural Earth credited anyway. |

**Names (run 46436922999, fixed 2026-11-30):** GeoNames gives some communes administrative names ("Canton de
Clervaux", "Ville d'Ettelbruck") and many aliases with affixes ("Gemeng Wolz", "Gemeinde Ulflingen", "Stad
Lëtzebuerg", "Kanton Wiltz", "Canton de Wiltz"). Since the naming rules of 2026-11-30 the affixes are removed from
the communes' own names (class A, any language), so these become "Clervaux", "Ettelbruck", "Wolz", "Ulflingen" and
"Wiltz" (dropped where they repeat a name). Luxembourg opts in to "Stad"/"Stadt" before a capital (`cityPrefixes`),
so a commune's "Stad Lëtzebuerg" becomes "Lëtzebuerg"; a town's (class P) names are never changed, so the same words
on a town are dropped as aliases, never rewritten. **Official names (D-085):** ACT's `COMMUNE` (French forms,
"Habscht" and "Helperknapp" as written there) is the French name only; the German and Luxembourgish names stay
GeoNames' (the commune's own, else its namesake town's: de "Luxemburg", lb "Lëtzebuerg"). Aliases that are
descriptions ("Wilz, chef-lieu de canton.", "Wormeldange, sur la Moselle.") or administrative forms ("Gemeng Keel")
are dropped and counted. **Postal rows matched to no
commune:** run 46442404544 showed rows of Hobscheid, Rosport, Brouch, Born, Greisch, Ansembourg, Buschrodt, Bous and
Ersange carrying their pre-merger commune codes (Habscht, Rosport-Mompach, Helperknapp, Groussbus-Wal,
Bous-Waldbredimus); they are joined by their place name where it is exactly one current town of the row's canton
(admin1) within 10 km of the row's point; the rest stay listed. Whether the postal file's admin1 codes are GeoNames'
canton codes is **unverified** (if not, no row is joined by name and all stay listed).

