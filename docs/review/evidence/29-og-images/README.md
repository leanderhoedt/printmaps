# Link-preview images (ticket 29)

These PNGs were rendered on 2026-11-07 by the production build at `b74dbeb`, with demo mode on:

- `home--demo.png`: `/opengraph-image`.
- `shop-d01--demo.png`: `/shops/demo-print-house-01/opengraph-image`. Three capabilities with known provision, each with its evidence wording.
- `shop-d10-city-level--demo.png`: a city-level demo shop whose capabilities are all "Not confirmed". It shows its name and place only.
- `synthetic-*.png`: records made up to test the layout, rendered through `shopCard` itself. They are not in the database. Each was a review finding (a name of 52 characters, a long compound word, long labels and a long import source), and none can push the mark and the maker credit off the card.

**Not as the approved design (D-025):** the background shows no OpenStreetMap street map, shop marker or OSM credit. That waits on the map data and tiles decision (ticket 22) and on the owner's sign-off (ADR-0009).
