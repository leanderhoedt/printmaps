# Belgium (BE): gazetteer sources

Geo-expansion ticket 04 (ADR-0012 §3, D-084 §3), Wave 1. **State (2026-11-30): not loaded anywhere.** The first GitHub
dry run (run 46433707392, BE NL LU) fetched GeoNames and Natural Earth, but Statbel's
`TF_EAE_LAND_OCCUPTN_sqlite.zip` answers GitHub's runner with an HTML bot-protection page (a normal client gets the ZIP):
**Belgium's land-area source is not reachable from GitHub's network.** Until a source is chosen (below, "Land-area
source: options"), every Belgian place would be left out for want of a land area. Checked facts carry their source and
date; anything unverified says so. Manifest: `scripts/gazetteer/sources.json`, country `BE`.

| Item | Belgium |
|---|---|
| **Places: source and licence** | GeoNames, `BE.zip` (main table) and `alternatenames/BE.zip`, plus `admin1CodesASCII.txt`. CC BY 4.0: "This work is licensed under a Creative Commons Attribution 4.0 License" ([dump readme](https://download.geonames.org/export/dump/readme.txt), read 2026-11-30); credit asked: "You should give credit to GeoNames when using data or web services with a link or another reference to GeoNames" ([geonames.org/export](https://www.geonames.org/export/)). |
| **Postal codes: source and licence** | GeoNames postal codes, `zip/BE.zip`, CC BY 4.0 ([zip readme](https://download.geonames.org/export/zip/readme.txt), read 2026-11-30); GeoNames' own `post` alternate names of the municipality and its seat. |
| **Boundary** | Natural Earth Admin 0 Countries 1:10m, 5.1.2 (`ne_10m_admin_0_countries.geojson`), feature `ADM0_A3 = BEL`: Belgium has no part overseas, and Natural Earth's map units split it into its three regions (geounits `BCR`, `BFR`, `BWR` in its attribute sheet), so the countries layer is used. Not yet checked by a dry run (the runs so far stopped at Statbel's download or left BE out). Public domain ([terms](https://www.naturalearthdata.com/about/terms-of-use/)). Belgium already has this polygon (migration 0002, rounded to 5 decimals); the loader keeps it. |
| **Land area: source and licence** | Statbel, "Land cover according to the Land Register by municipality and detailed cadastral type", 1983–2026 ([dataset](https://statbel.fgov.be/en/open-data/land-cover-according-land-register)): the municipality's total area in km², water and the coastal strip included, from the CADGIS files since 2018 ([definition](https://statbel.fgov.be/en/themes/housing/land-use-according-land-register)). CC BY 4.0: "Statbel's open data are published under the Creative Commons Attribution 4.0 license (CC BY 4.0)", credit "Source: Statbel" with the licence link and the changes ([licence page](https://statbel.fgov.be/en/cc-40), read 2026-11-30). |
| **Version and checksum** | GeoNames: daily export, **not pinned yet**; listing of 2026-11-30: `BE.zip` 663K, `alternatenames/BE.zip` 469K, `zip/BE.zip` 44K, `admin1CodesASCII.txt` 148K. Pinned from the reviewed dry run's report (sha256 per extracted file). Natural Earth: pinned, `git-blob-sha1:5ebc66e25fc1af01edaebe9375c546655e04cf1e` at tag v5.1.2 (commit `f1890d9f`, 13,287,234 bytes, GitHub's tree API). Statbel: SQLite file in `TF_EAE_LAND_OCCUPTN_sqlite.zip`, **not pinned yet**. |
| **Entity type** | The municipality (gemeente, commune, Gemeinde): GeoNames feature `ADM4`. Its admin4 code equals the NIS (REFNIS) code: Gent's hierarchy is VLG (ADM1, 3337388) → VOV (ADM2, 2789733) → arrondissement 44 (ADM3, 2797655) → Gent 44021 (ADM4, 2797657) ([geonames.org/2797656](https://www.geonames.org/2797656), read 2026-11-30). GeoNames already has the 2025 mergers (Merelbeke-Melle 44088). |
| **Administrative hierarchy** | Region (admin1: `VLG`, `WAL`, `BRU`) → province (admin2: `VAN`, `VBR`, `VLI`, `VOV`, `VWV`, `WBR`, `WHT`, `WLG`, `WLX`, `WNA`; Brussels none) → arrondissement → municipality. Explicit mappings in the manifest: region names stay "Flemish Region", "Walloon Region", "Brussels-Capital Region" (GeoNames says "Flemish Region", "Wallonia", "Brussels"; the existing filter ids must not change); provinces in English; official languages nl (Flanders), fr (Wallonia), fr and nl (Brussels), de for the nine German-speaking municipalities by NIS code. |
| **Place coverage and missing entries** | All ADM4 municipalities in GeoNames' file (565 since the 2025 mergers, 581 before; expected, the dry run counts them). A municipality is left out, and listed, without a land area, without an official name, or when a name equals a taxonomy term. A seat beyond the 2 km border tolerance still loads and is listed (Baarle-Hertog: its seat lies in an enclave 3.5 km outside Natural Earth's line, so its shops are listed at city level without a map point). GeoNames' Gent has the label of the local seed's `ghent`: the fixture manifest declares it distinct (`existingPlaces`); production has no such place. The labelled fixture places (`ghent`, `antwerp`, `brussels`, `liege`) are local only; loaded places get their own slugs. |
| **Postal-code coverage** | Join by the municipality's code in the postal file's `admin code3` column: **unverified** (the column's content is not documented; the dry run reports unmatched rows, and the column is changed in the manifest if needed). Under `place` (BE) a shop's code must be one of its place's codes, so a place without codes refuses every shop code: the report counts them. A code shared by municipalities is listed on each. |
| **Reference-point provenance** | The GeoNames point of the populated place of the municipality's name inside its admin path (Gent: the city 2797656, a plain `PPL`), else its highest-ranked seat (`PPLA`…`PPLA4`), else the municipality's own GeoNames point (Ixelles in the fixture). The report counts each. |
| **Land-area provenance** | Statbel's total municipal area, joined by NIS code. **Unverified:** the SQLite file's table and columns, and whether a municipality has one row (the table is by cadastral type and year). The manifest's query is a guess; a dry run whose query fails refuses Belgium and names the file's tables and columns, and a code listed twice refuses it too. Alternatives if the SQLite file does not fit: Statbel's population density table (XLSX, 1 January 2026), Eurostat's LAU file (XLSX; "total area … if available"). Both need an XLSX reader the loader does not have. |
| **Known limitations** | Natural Earth 1:10m omits the Baarle-Hertog enclaves and generalises the border (Kelmis' seat 821 m outside, within the tolerance, listed for review). A seat's point is a town centre, not a centroid. GeoNames' daily files change, so a dry run's pins hold for one export. |
| **Required attribution** | GeoNames (link, CC BY 4.0, changed: selected, mapped and combined); "Source: Statbel" with the CC BY 4.0 link and the change (areas selected); Natural Earth credited anyway. Carried in `sources.attribution`; the methodology page's wording needs the owner (ticket 05) before the first production load. |

## Land-area source: options (2026-11-30, for the owner)

Statbel's file host refuses data-centre clients, so the workflow cannot fetch it. Checked:

| Candidate | Reachable from GitHub? | Licence (read 2026-11-30) | Fit |
|---|---|---|---|
| Statbel, the same SQLite file | No (bot protection on `statbel.fgov.be/sites/default/files`, run 46433707392) | CC BY 4.0 ([statbel.fgov.be/en/cc-40](https://statbel.fgov.be/en/cc-40)) | The intended source; its table and columns are still unverified |
| Statbel BE.STAT (`bestat.statbel.fgov.be/bestat/api/views/<id>/result/…`) | Unknown; only PDF results were found, no CSV or JSON endpoint confirmed | CC BY 4.0 (Statbel) | Same publisher; needs a view of area per municipality and a machine format, neither confirmed |
| Eurostat LAU lists (XLSX, "total population and total area" per LAU "if available", [page](https://ec.europa.eu/eurostat/web/nuts/local-administrative-units)) | Likely (ec.europa.eu) | Eurostat copyright notice: reuse, commercial included, with acknowledgement (CC BY 4.0, Decision 2011/833/EU), third-party material excepted ([notice](https://ec.europa.eu/eurostat/en/help/copyright-notice)); the LAU page's own "non-commercial … if all sources are properly mentioned" sentence appears to concern the historical population collection (to confirm) | XLSX only: the loader would need an XLSX reader; Belgian areas there come from Statbel |
| Eurostat GISCO LAU (`AREA_KM2`, [page](https://ec.europa.eu/eurostat/web/gisco/geodata/statistical-units/local-administrative-units)) | Likely | **Not usable as is:** "the data will not be used for commercial purposes", and "© EuroGeographics for the administrative boundaries" must be shown; commercial use needs a EuroGeographics licence ([download rules](https://ec.europa.eu/eurostat/web/gisco/geodata/statistical-units)) | Atlas by PREPTA is a commercial context: rejected |
| NGI-IGN AdminVector (boundaries) | Unknown (geo.be) | **Conflicting:** one catalogue lists CC BY 4.0, another "Commercial use of the data under any form is strictly forbidden" ([transportdata.be](https://transportdata.be/dataset/a6d3411e-6bdc-496e-84d3-915b0eb8ff95)) | Boundaries only: an area computed from polygons, not a published figure (a methodology change) |
| FPS Finance (cadastre) open data | Root page answers 403 to a plain client | Custom FPS Finance licence based on Creative Commons (not a standard one) | Parcels, not municipal totals |

**Proposal (smallest compliant change, not built):** the owner downloads Statbel's `TF_EAE_LAND_OCCUPTN_sqlite.zip` once
on an ordinary connection; the operator extracts one row per municipality (REFNIS code, total area in km², reference
year) into a small CSV (about 565 rows, about 15 KB), committed in a reviewed lane with the source URL, retrieval date,
the file's sha256 and the credit "Source: Statbel, CC BY 4.0; changed: municipal totals extracted". The manifest's
Statbel entry then points at that file at a fixed commit and pins its checksum. CC BY 4.0 allows the redistribution
with that credit. The same download settles the SQLite schema (the manifest's query is a guess). Waiting for the go.

**Names:** Statbel's file is not wired yet, so Belgium has no national name column: its official names stay
GeoNames' (docs/GAZETTEER.md "How a place is made"); Statbel's name columns (Dutch, French, German) are to be declared
when its source is settled. `landArea.name` takes one column and one language today; Belgium will need a map from
language to column (Statbel's nl, fr and de names, each filled only where it is an official language of the region,
D-085), a change to the loader before Belgium's names can come from Statbel. Otherwise the naming rules of 2026-11-30 apply as for the Netherlands:
affixes removed from the municipality's names, the English name GeoNames' preferred English name of the town of
exactly the official name (any other English candidate waits for the owner's decision in `nameEn`, and apply refuses
until then), no alias naming a current town of another municipality. English exonyms are expected for Ghent (Gent),
Antwerp (Antwerpen), Bruges (Brugge) and Brussels (Bruxelles / Brussel), but **unverified**: they depend on GeoNames'
English names of those towns, and Belgium has not been dry-run yet (the land-area source blocks it). The report lists
each, and the manifest's `nameEn` records the owner's decisions.

