# Netherlands (NL): gazetteer sources

Geo-expansion ticket 04 (ADR-0012 §3, D-084 §3), Wave 1. **State (2026-11-30): not loaded anywhere.** The first GitHub
dry run (run 46434046978, NL and LU) fetched GeoNames and Natural Earth; CBS's answer failed (HTTP 500) on the
manifest's first query, now corrected (below, verified with metadata requests only). The next run (46435454773)
fetched every file and refused only NL's polygon code (Boundary, below). Manifest: `scripts/gazetteer/sources.json`, country `NL`.

| Item | Netherlands |
|---|---|
| **Places: source and licence** | GeoNames, `NL.zip` and `alternatenames/NL.zip`, plus `admin1CodesASCII.txt`. CC BY 4.0 ([dump readme](https://download.geonames.org/export/dump/readme.txt), read 2026-11-30). |
| **Postal codes: source and licence** | GeoNames postal codes, `zip/NL.zip`: "for CA, NL and UK only the first part of the codes"; the full codes are in `NL_full.csv.zip` ([zip readme](https://download.geonames.org/export/zip/readme.txt), read 2026-11-30). The four-digit file is used: NL's `postal_key` compares the four digits (migration 0049). CC BY 4.0. |
| **Boundary** | Natural Earth Admin 0 **map units** 1:10m, 5.1.2 (`ne_10m_admin_0_map_units.geojson`), so that the polygon is the European Netherlands only, not Bonaire, Sint Eustatius and Saba. **`GU_A3 = NLX`** (TYPE "Geo core", ADM0_A3 NLD, bounding box 3.35,50.75,7.20,53.56), named by the GitHub dry run's candidate list (run 46436379555, 2026-11-30); the Caribbean Netherlands is `NLY`, and Aruba, Curaçao and Sint Maarten are their own units. The first guess, `NLD`, matched nothing (run 46435454773). Public domain. |
| **Land area: source and licence** | CBS, "Kerncijfers wijken en buurten 2025", table 86165NED, updated 15-10-2026 ([table](https://www.cbs.nl/nl-nl/cijfers/detail/86165ned)), through its OData API. **Verified 2026-11-30** (`DataProperties`, and `$top=3` samples): the geographic key is `WijkenEnBuurten` (`GM0363`, padded with spaces; `Codering_3` repeats it), `SoortRegio_2` is "Gemeente" for municipalities, `OppervlakteLand_116` is "Oppervlakte land", unit "ha", whole hectares ("De oppervlakte land wordt uitgedrukt in hele hectaren"; land and water from Bestand Bodemgebruik 2017). The first query filtered on `Codering_3` and answered HTTP 500 on GitHub's runner (with `$top=3` locally, that filter was ignored); the manifest now filters on the key, `$filter=startswith(WijkenEnBuurten,'GM')&$select=WijkenEnBuurten,OppervlakteLand_116`, which answered 200 with 342 municipalities, no paging, 25,596 bytes (sha256 `a64bb4b36bd1b57fe8ac74b6b58ad7eb689cb99b06f80fc08b147e5867d96cde` locally; pinned from the reviewed dry run, an API answer). Amsterdam (GM0363) 18,812 ha. CC BY 4.0: "Tenzij anders vermeld, is op de inhoud van deze website de Creative Commons Naamsvermelding (CC BY 4.0) van toepassing", and the data's origin must be named ([copyright](https://www.cbs.nl/nl-nl/over-ons/website/copyright), read 2026-11-30). |
| **Version and checksum** | GeoNames: daily export, **not pinned yet** (listing of 2026-11-30: `NL.zip` 711K, `alternatenames/NL.zip` 435K, `zip/NL.zip` 62K). Natural Earth map units: pinned, `git-blob-sha1:003025bf947f0c083318dfdb86a69b8dd0678947` at tag v5.1.2 (13,526,439 bytes). CBS answer: **not pinned yet** (an API answer, pinned from the reviewed dry run). |
| **Entity type** | The municipality (gemeente): GeoNames feature `ADM2`, named "Gemeente …"; GeoNames' English names of municipalities are "X Municipality" (185 of 342 in run 46436922999, some misspelt "Municipalty", "Municipalitye"), and one is wrong: Gemeente Nijkerk (2750064) is labelled "Hoogland Municipality" ([geonames.org search](https://www.geonames.org/search.html?q=Hoogland+Municipality&country=NL), 2026-11-30), while the village Hoogland (2753686) lies in Amersfoort. Since the naming rules of 2026-11-30 (docs/GAZETTEER.md "How a place is made"), affixes are removed from the municipality's names, a place's English name is GeoNames' preferred English name of the town of exactly the official name, else (until the owner decides in `nameEn`) the official Dutch name, and an alias naming a current town of another municipality is left out (so no "Hoogland" on Nijkerk). The official Dutch name is CBS's `Gemeentenaam_1` (below), Frisian GeoNames' (Friesland only): in the fixture the two Bergens are "Bergen (NH.)" and "Bergen (L.)", slugs `bergen-nh` and `bergen-l`. What the real names give is **unverified until the next dry run**. Its admin2 code is the CBS gemeentecode without `GM` (Amsterdam: "Gemeente Amsterdam", ADM2 `0363`, 2759793; [geonames.org/2759794](https://www.geonames.org/2759794), read 2026-11-30); the `GM` prefix joins it to CBS (inferred from the codes, not documented). |
| **Administrative hierarchy** | Province (admin1, FIPS-style numbers: Drenthe 01, Friesland 02, Gelderland 03, Groningen 04, Limburg 05, Noord-Brabant 06, Noord-Holland 07, Utrecht 09, Zeeland 10, Zuid-Holland 11, Overijssel 15, Flevoland 16) → municipality. The province is the place's `region` (so "Bergen, Limburg" and "Maastricht, Limburg" read as labels); `region_code` is the FIPS number, not ISO 3166-2. No province column. Official language nl; in Friesland also fy where GeoNames has a Frisian name. |
| **Place coverage and missing entries** | All ADM2 municipalities in GeoNames' file (342 on 1 January 2025, expected; the dry run counts them). CBS's table follows the division of 1 January 2025; a municipality merged since is left out without a land area until CBS's next table, and listed. |
| **Postal-code coverage** | Four-digit codes only, joined by the municipality's code in the postal file's `admin code2` column: **unverified**; the dry run reports unmatched rows. Shops' full codes (`3011 AB`) are compared by their four digits. |
| **Reference-point provenance** | The GeoNames point of the municipality's town of its name (Amsterdam: the capital, `PPLC`), else its seat (Súdwest-Fryslân: Sneek), else the municipality's own point. A merged municipality's seat name ("Sneek") becomes an alias, so the town people write finds its municipality. |
| **Land-area provenance** | CBS's land area (without inland and outer water), joined by `GM` + the GeoNames admin2 code to the `WijkenEnBuurten` key. The table follows the division of 1 January 2025 (342 municipalities). |
| **Known limitations** | Places are municipalities: a village inside a merged municipality is found only through the seat's alias or not at all. Two Bergens (North Holland, Limburg) are named by CBS's official names ("Bergen (NH.)", `bergen-nh`, and "Bergen (L.)", `bergen-l`; verified at CBS for GM0893, the slugs unverified until the next dry run), and both keep "Bergen" as an alias, so a search for "Bergen" offers both. Natural Earth's NL polygon is generalised like Belgium's. |
| **Required attribution** | GeoNames (link, CC BY 4.0, changed); "Bron: CBS" / "Source: CBS" with the CC BY 4.0 link and the change (land areas selected); Natural Earth credited anyway. |

**Official names (D-085, Claude's implementation decision):** from CBS's `Gemeentenaam_1` ("De naam van de bestuurlijke gemeente.
Deze naam volgt de officiële schrijfwijze", `DataProperties`, read 2026-11-30; padded with spaces like the codes),
added to the manifest's `$select`. Verified with two small requests: GM0518 is "'s-Gravenhage", GM0893 "Bergen (L.)".
GeoNames' names are aliases only, so run 46442404544's `steenwijk`, `gulpen` and `son` become Steenwijkerland,
Gulpen-Wittem and Son en Breugel; the outcome is checked by the next dry run. CBS's name fills the Dutch name only.
In Friesland (`languages.byRegion` `02`: nl, fy) the Frisian name stays GeoNames' (the municipality's own, else its
namesake town's: Leeuwarden keeps fy "Ljouwert"); CBS's Frisian names (Súdwest-Fryslân) are its Dutch name. A code in
CBS's answer without a name refuses the country.

**English names to review (D-085; the owner sees each decision with the load approval):** only GeoNames' preferred English name of the town of exactly the
official name is taken by itself, so Ouder-Amstel, Borsele, Almere and Bergen (L.) keep their names (run 46442404544
gave them a village's or district's). Every other English candidate needs a decision in the manifest's `nameEn`
before any apply: "The Hague" is a town found by its Dutch alternate, not by "'s-Gravenhage", so the dry run lists it
as "decision needed" and apply refuses until `nameEn` records "The Hague" or "'s-Gravenhage". "Flushing" is taken
only if GeoNames prefers it for the town Vlissingen; otherwise it waits for a decision too ("Vlissingen" rejects it).

**`nameEn` in the production manifest (2026-11-30): Claude's proposals, not the owner's decisions.** The owner
reviews them with the approval of the production load. They settle the 10 candidates of run 46448892748 (its plan
then has no "decision needed") and drop the province suffix CBS adds to six names; the official Dutch name keeps it.

| GeoNames id | Official name (CBS) | `nameEn` | Why |
|---|---|---|---|
| 2745391 | Vlissingen | Vlissingen | rejects the archaic "Flushing" |
| 2747372 | 's-Gravenhage | The Hague | the established English name |
| 2749027 | Ouder-Amstel | Ouder-Amstel | rejects "Ouderkerk aan de Amstel", a village |
| 2750894 | Middelburg (Z.) | Middelburg | suffix dropped |
| 2751873 | Laren (NH.) | Laren | suffix dropped |
| 2754392 | Hengelo (O.) | Hengelo | suffix dropped |
| 2758588 | Borsele | Borsele | rejects "Borssele", a village |
| 2759152 | Bergen (L.) | Bergen (Limburg) | two municipalities named Bergen: the province, in English |
| 2759151 | Bergen (NH.) | Bergen (North Holland) | the same (no candidate: suffix only) |
| 2759343 | Beek (L.) | Beek | suffix dropped |
| 6544259 | Almere | Almere | rejects "Almere Stad", a district |
| 2746746 | Stein (L.) | Stein | suffix dropped (no candidate) |
| 2748075 | Rijswijk (ZH.) | Rijswijk | suffix dropped (no candidate) |

A decision may name a municipality without candidates (Stein, Rijswijk, Bergen (NH.)); the plan only checks that the
id is a municipality of the extract. **Postal rows matched to no municipality:** run 46442404544 showed
20 rows of Hellevoetsluis without admin2 (merged into Voorne aan Zee in 2023); they are joined by their place name
to the one current town of that name in the row's province (admin1) within 10 km of the row's point.

