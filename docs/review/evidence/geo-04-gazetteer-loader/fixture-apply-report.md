# Gazetteer load: applied (labelled fixture extract)

2026-11-30T13:53:13.963Z. Countries: BE, NL, LU.

## Files

| File | Source | Bytes | sha256 | Checksum |
|---|---|---|---|---|
| geonames/BE.txt | geonames | 2132 | 974db9edb682ec8f6372d644757c21a7df71a9831072a11bea655aedac96e5e0 | match |
| geonames/alternatenames/BE.txt | geonames | 1233 | 7f527a87f33a83145d8f3cc1cc4c1911c1a3bd2978912182b1f8fe42d4d1c637 | match |
| geonames/zip/BE.txt | geonames | 3079 | c2c4a5e724d1c3526b52c7bb6fd28109faa393f44529de0033298c7b03b98d61 | match |
| geonames/NL.txt | geonames | 1119 | f0e0e3003eb89c8097a4c6be3c3c9e319bf6e964f72c01d12aa47b893f0ff321 | match |
| geonames/alternatenames/NL.txt | geonames | 548 | 95e80109ea01400e4c57fedc94d0d14b81c07dd6b8d64b5f08ec9123b390b979 | match |
| geonames/zip/NL.txt | geonames | 522 | dbb9071cc21d3c9beac88c05869ebce4e30f89830a1820ed0e536a717b0f77fc | match |
| geonames/LU.txt | geonames | 490 | dfe04a239ece9b9e2eb489b8d182beb479120e940e47ce1d6268328a4640d4d7 | match |
| geonames/alternatenames/LU.txt | geonames | 358 | 2b9a9d9b10ee816fc57d5544b1768443c50c33771759e8203174014a7bbd1bc9 | match |
| geonames/zip/LU.txt | geonames | 311 | 86a2db83af0e0a0267bcfe369c8596079e72b46e2e14d421b2b38bc2b19befc8 | match |
| geonames/admin1CodesASCII.txt | geonames | 332 | 43252b69fd60d246d22b477b4eea53709e96361ecc093a4043ccd4d4b0a7962b | match |
| naturalearth/ne_10m_admin_0_countries.geojson | naturalEarth | 14804 | 803455d635f57031543081c4e65ee1fd6ec0253c3524d77a1e0d458be14f4b0f | match |
| naturalearth/ne_10m_admin_0_map_units.geojson | naturalEarth | 1035 | 9ec03fa485dde772b088d12cdfaa2709a4f5c2fb466efe306972e0f2fb6c5728 | match |
| landarea/be-statbel.csv | statbel | 191 | e64c44d6bd42eadbea0518ea4b2717f51451024dc1e09dcbb660f57387c2392c | match |
| landarea/nl-cbs-86165NED.json | cbs | 458 | 8f9aa4e1a43124dcca474380bfb431fde2e57abac98a8d037f1960c9da53a519 | match |
| landarea/lu-act.csv | act | 75 | 7f97aa299f5b1398fb81f09fea6f016a72c7d1b90e851b3b71cb22c6f7d25e33 | match |

## Sources

- Fixture GeoNames extract (labelled, local only), CC BY 4.0, fixture-2026-11-30; files sha256 faedd10a44b7e00c (inserted). Attribution: "Fixture rows in GeoNames' format (geonames.org, CC BY 4.0), written by hand for tests; changed: selected"
- Fixture Natural Earth extract (labelled, local only), Public domain, fixture-2026-11-30; files sha256 24585005fb23a37c (inserted). Attribution: "Made with Natural Earth (fixture: Belgium as migration 0002, the Netherlands and Luxembourg hand-drawn)"
- Fixture Statbel municipality areas (labelled, local only), CC BY 4.0, fixture-2026-11-30; files sha256 e0c4a4a28000cd57 (inserted). Attribution: "Source: Statbel (fixture values), CC BY 4.0; changed: rounded"
- Fixture CBS municipal land areas (labelled, local only), CC BY 4.0, fixture-2026-11-30; files sha256 f81fdc022663f0b4 (inserted). Attribution: "Source: CBS (fixture values), CC BY 4.0; changed: rounded"
- Fixture ACT commune areas (labelled, local only), CC0 1.0, fixture-2026-11-30; files sha256 e7361d32be77bd49 (inserted). Attribution: "Source: Administration du cadastre et de la topographie, data.public.lu (fixture values)"

## BE

- Polygon: Belgium (bbox 2.522, 49.495, 6.375, 51.496), kept.
- Places: 8 new, 0 changed, 0 unchanged, 1 left out, 0 in the database but not in this extract (kept).
- Reference points: 7 from the seat, 1 from the municipality's own point.
- Border (2 km tolerance): 6 inside the polygon, 1 outside but within the tolerance, 1 beyond it, 0 more than 25 km outside. All load (the far ones only when the manifest acknowledges them); review each listed place.
  - within the tolerance: Kelmis (90063040), 821 m outside
  - beyond the tolerance: Baarle-Hertog (90013002), 3540 m outside; a shop there is listed at city level, without a map point
- Postal codes: 39 distinct codes by key; 0 places without one; 1 postal rows matched no municipality; 0 refused by BE's rule; 0 places with codes the source dropped (kept).
- Names: 10 aliases added; 0 aliases left out as taxonomy collisions; 0 places left out by the taxonomy policy (FR-054.4); 1 labels shared by several places.
  - aliases of ghent-flemish-region-be: Gand
  - aliases of mechelen: Malines, Mecheln
  - aliases of baarle-hertog: Baerle-Duc
  - aliases of ixelles: Ixelles - Elsene
  - aliases of mons: Bergen
  - aliases of kelmis: La Calamine
  - aliases of voeren: 's-Gravenvoeren, Fourons, Fouron-le-Comte
  - same label "Ghent, Flemish Region": ghent, ghent-flemish-region-be
- Existing places of another source with a new place's label: 1.
  - Ghent (2797657) and "ghent": declared distinct (loaded)
- place_names keys added: 20.
- Left out: Lontzen (90063048): no land area for code 63048 in landarea/be-statbel.csv
- New: ghent-flemish-region-be (Ghent)
- New: mechelen (Mechelen)
- New: baarle-hertog (Baarle-Hertog)
- New: ixelles (Ixelles)
- New: mons (Mons)
- New: eupen (Eupen)
- New: kelmis (Kelmis)
- New: voeren (Voeren)

## NL

- Polygon: Netherlands (bbox 3.370, 50.750, 7.200, 53.450), inserted.
- Places: 5 new, 0 changed, 0 unchanged, 0 left out, 0 in the database but not in this extract (kept).
- Reference points: 5 from the seat, 0 from the municipality's own point.
- Border (2 km tolerance): 5 inside the polygon, 0 outside but within the tolerance, 0 beyond it, 0 more than 25 km outside. All load (the far ones only when the manifest acknowledges them); review each listed place.
- Postal codes: 7 distinct codes by key; 0 places without one; 1 postal rows matched no municipality; 0 refused by NL's rule; 0 places with codes the source dropped (kept).
- Names: 2 aliases added; 0 aliases left out as taxonomy collisions; 0 places left out by the taxonomy policy (FR-054.4); 0 labels shared by several places.
  - aliases of sudwest-fryslan: Sneek, Snits
- Existing places of another source with a new place's label: 0.
- place_names keys added: 9.
- New: amsterdam (Amsterdam)
- New: utrecht (Utrecht)
- New: bergen (Bergen)
- New: bergen-limburg-nl (Bergen)
- New: sudwest-fryslan (Súdwest-Fryslân)

## LU

- Polygon: Luxembourg (bbox 5.730, 49.460, 6.530, 50.160), inserted.
- Places: 2 new, 0 changed, 0 unchanged, 0 left out, 0 in the database but not in this extract (kept).
- Reference points: 2 from the seat, 0 from the municipality's own point.
- Border (2 km tolerance): 2 inside the polygon, 0 outside but within the tolerance, 0 beyond it, 0 more than 25 km outside. All load (the far ones only when the manifest acknowledges them); review each listed place.
- Postal codes: 4 distinct codes by key; 0 places without one; 0 postal rows matched no municipality; 1 refused by LU's rule; 0 places with codes the source dropped (kept).
  - refused: L-999 (does not fit LU's rule)
- Names: 0 aliases added; 0 aliases left out as taxonomy collisions; 0 places left out by the taxonomy policy (FR-054.4); 0 labels shared by several places.
- Existing places of another source with a new place's label: 0.
- place_names keys added: 6.
- New: luxembourg (Luxembourg)
- New: esch-sur-alzette (Esch-sur-Alzette)

## Database growth

- places: 8192 bytes
- place_names: 8192 bytes
- coverage_areas: 0 bytes
- place_names_estimate: 7280 bytes
