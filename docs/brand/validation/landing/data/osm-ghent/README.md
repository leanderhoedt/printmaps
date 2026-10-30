# Ghent basemap extract (OpenStreetMap): prototype only

**Status:** validation-prototype data for the Ghent street-level views (landing city zoom, `/explore`, `../plate-ghent.svg`).

- **Not production data.** It does not decide the production map stack, which stays a separate decision (DP-16). Nothing here locks in a provider, a tile format or a style.
- **Geography only.** No shop, business or point-of-interest data was taken from OpenStreetMap. The demo shops in `../shops-demo.geojson` are fictional fixtures at synthetic positions, kept in a separate file.

## Owner requirements (D-030, verbatim, 2026-10-30)
> I approve **Option 1 — OpenStreetMap extract for the Ghent prototype only**.
> 1. Use a small, appropriately licensed OSM-derived geographic extract covering Ghent, with sufficient street and neighborhood detail for realistic map validation.
> 2. Apply the approved Printed Atlas visual identity, including ivory, ink and vermilion. The basemap should feel distinctive and editorial, not like a generic Google Maps clone.
> 3. Ensure streets, waterways, parks, neighborhoods and labels are readable at relevant zoom levels.
> 4. Keep print-shop markers visually dominant over the basemap.
> 5. Maintain visible OpenStreetMap attribution, including a link to the applicable licensing information.
> 6. Do not bulk-download tiles from public OpenStreetMap tile servers.
> 7. Keep geographic data separate from shop listings and avoid fabricating real business locations.
> 8. Validate actual mobile map usability, not only static screenshots.
> 9. Ensure the prototype data source does not create architectural lock-in. The production tile provider remains a separate decision under DP-16.
> 10. Document the extract's source, license, generation process and limitations in Markdown.

| # | Status in the prototype |
|---|---|
| 1 | Met: one Overpass query, streets, water, parks, rail, 50 place names (see Source) |
| 2 | Met: map tokens, editorial hairlines (VISUAL-REVIEW round 2, independent reviewer) |
| 3 | **Partly met.** Streets, waterways and parks are readable; district and neighbourhood names show. Street and water names are not drawn (no glyph server), and short phones show no names at the city view. Production labels: DP-16, FR-009 map quality. |
| 4 | Met: HTML markers above the canvas, ink clusters |
| 5 | Met: "© OpenStreetMap contributors" linked to /copyright at every width |
| 6 | Met: no tiles downloaded |
| 7 | Met: demo shops are fictional fixtures in a separate file |
| 8 | **Partly met.** Live map driven in headless Chrome with touch emulation at 320–430px, not on real phones. Real devices: SL14. |
| 9 | Met: GeoJSON in the prototype only; DP-16 open |
| 10 | Met: this file |

## Source and licence

| | |
|---|---|
| Data | © OpenStreetMap contributors |
| Licence | Open Database License (ODbL) 1.0: <https://opendatacommons.org/licenses/odbl/1-0/> |
| Attribution shown | “© OpenStreetMap contributors”, linked to <https://www.openstreetmap.org/copyright>, in the live map's attribution control at every width. The static plate carries the same text in its corner. |
| How it was fetched | **One** Overpass API query to `https://overpass-api.de/api/interpreter`, 2026-10-30 09:43 UTC. OSM base timestamp: 2026-10-30T09:42:19Z. **No map tiles were downloaded from any tile server.** |
| Raw response | 32,658,613 bytes, SHA-256 `3068dffed81bbcd19767781631a1eef032bc9e3e0b765c205cd678ea150d3a7a`. Kept outside the repo and treated as untrusted data. |
| Query bbox | south 50.995, west 3.620, north 51.120, east 3.830 |
| Kept area (live map layers) | the query bbox. Minor streets only inside 3.640–3.810 / 51.003–51.110. |
| Plate frame (`plate-ghent.svg`) | west 3.630, south 51.003, east 3.810, north 51.112. Fixed, because the profile and social builders place points on it. |

The query (SHA-256 `8eee6cb47ab6b92f311dc54751b35a0b568199e8e6cf000be90f29b622c6b970`):

```
[out:json][timeout:180][bbox:50.995,3.620,51.120,3.830];
(
  way[highway~"^(motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|unclassified|residential|living_street|pedestrian)$"];
  way[waterway~"^(river|canal)$"];
  way[natural=water]; relation[natural=water];
  way[leisure~"^(park|garden|nature_reserve)$"]; relation[leisure~"^(park|nature_reserve)$"];
  way[landuse~"^(forest|grass|recreation_ground|cemetery|meadow|village_green)$"]; relation[landuse~"^(forest|recreation_ground|cemetery)$"];
  way[natural=wood]; relation[natural=wood];
  way[railway=rail][!service];
  node[place~"^(suburb|neighbourhood|quarter)$"];
);
out body;
>;
out skel qt;
```

## Generation

1. `curl --data-urlencode data@query.overpassql https://overpass-api.de/api/interpreter > ghent-overpass.json`. Run in an empty scratch directory outside the repo.
2. `osmtogeojson ghent-overpass.json > ghent.geojson`. This used the npm package `osmtogeojson@3.0.0-beta.5`, installed in its own scratch directory. Output: 26,971 features, SHA-256 `57235cbf8a3a0aee3856b6e05ad358995bb583d1467d40d76a78c711148ff6e5`.
3. `node docs/brand/validation/landing/data/osm-ghent/build-osm.mjs <path>/ghent.geojson` (Node standard library only):
   - **Classify:** roads into `major` (motorway, trunk, primary), `mid` (secondary, tertiary) and `minor` (residential, unclassified, living street, pedestrian). Green into `park`, `wood`, `grass` and `cemetery`.
   - **Clip and simplify:** clip to the kept area (the plate is also clipped to its frame), then Douglas–Peucker in local metres (3 m roads and water, 6 m minor streets and green, ring-aware).
   - **Drop small features:** minor street pieces under 25 m, water under 800 m², grass under 2 ha and other green under 0.8 ha.
   - **Write:** coordinates rounded to 5 decimals (about 1 m), one multi-geometry feature per class.
   - **Render the plate:** `../plate-ghent.svg`.

| File | Content | Size |
|---|---|---:|
| `osm-roads.geojson` | 3 MultiLineStrings (`c`: major / mid / minor), 10,545 source pieces | 528 KB |
| `osm-water.geojson` | water polygons (rivers, docks, ponds) | 158 KB |
| `osm-waterways.geojson` | river and canal centrelines (`k`) | 29 KB |
| `osm-green.geojson` | parks, woods, grass, cemeteries (`k`) | 370 KB |
| `osm-rail.geojson` | rail lines | 30 KB |
| `osm-places.geojson` | 50 suburb / neighbourhood / quarter points with `name` | 7 KB |
| `../plate-ghent.svg` | static street-level plate, 720 × 693.7 units, Web Mercator. Frame `data-frame="3.630,51.003,3.810,51.112"`. Geography only, 26 collision-free neighbourhood labels, OSM credit. | 272 KB |

## Styling in the live map

`../../atlas-map.js` draws the extract with the map tokens (`--map-land`, `--map-water`, `--map-park`, `--map-arterial`, `--map-rail`, `--ink`), as editorial hairlines: green and water from zoom 9.5, major and mid roads from 9.5–10, rail from 10, minor streets fading in from 11.4. City framing never goes below zoom 9.5, so a phone's default city view always shows water, parks and major roads. Inside the extract the coarse Natural Earth roads, rivers and rail are filtered out (`within`). Place names are DOM labels from `osm-places.geojson`. From zoom 10 to 11.5 only names within 3.5 km of the Ghent reference point show; the extract has no deelgemeente nodes, and its peripheral hamlets include homonyms such as a second "Bijloke". From zoom 11.5 all names show. A greedy collision pass places them clear of each other, the markers, the `Map | List` switch and the controls. Shop markers stay HTML buttons above the canvas.

## Using `plate-ghent.svg` (profile and social builders)

- **Styling:** classes `pg-*` with `var(--map-*, fallback)` colours. Inline it in a page that loads `atlas.css` to get light and dark tokens. As an `<img>`, it falls back to the light map tokens.
- **Placing points:** `x = (lon − 3.630) / 0.180 × 720` and `y = (mercY(51.112) − mercY(lat)) / (mercY(51.112) − mercY(51.003)) × 693.7`, where `mercY(φ) = ln tan(π/4 + φ/2)`.
- **Labels:** set at 13.5 units, so they read at about 12px when the plate renders ≥ 650px wide. Smaller renders should hide `.pg-labels`, because readable text never goes below 12px.
- **Credit:** keep the corner text. Every page that shows the plate must also link to <https://www.openstreetmap.org/copyright>.

## Limits

- **Ghent only.** Other places keep the Natural Earth layers, which have no streets. On wide desktop views of Ghent, the street detail stops at the extract's edge. From zoom 9.5 the live map marks that edge with a hairline neatline and washes the area outside it with the land colour, so the stop reads as a plate edge.
- **Snapshot.** The extract is a one-off from 2026-10-30. Edits after that date are not included, and the data has not been reviewed for errors.
- **No names on the map except districts and neighbourhoods.** There is no glyph server, so the live map draws place names as DOM labels. Street and water names are not shown.
- **Simplification drops detail:** small paths, service roads, footways, buildings and points of interest are not included.
- **Prototype only.** Production needs a licensed tile or vector service decided under DP-16, with that provider's attribution.
