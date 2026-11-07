# Search at scale (ticket 15)

How long `search_shops` and `search_scope_counts` take with many more shops than the fixtures, measured by
`search-scale.sql`: it inserts synthetic published shops (a third city-level) inside one transaction, runs
`EXPLAIN (ANALYZE)` as `atlas_public` and rolls back. Nothing stays in the database.

Local stack, 2026-11-07, Postgres 18.6, PostGIS 3.7.0, on a laptop with a load average of about 9 from other projects.
The local gazetteer has only 4 Belgian places, so every synthetic shop sits near one of them, about a quarter near
Ghent. That is a worst case for a Ghent search: with the full gazetteer (Belgium has about 565 municipalities) far fewer
shops fall inside 15 km.

| Query | 5,000 shops | 20,000 shops |
|---|---|---|
| `search_shops('ghent', 50, 15)`: the default Explore search | 21 ms | 82 ms |
| `search_shops('ghent', 50, null, true)`: everywhere, by name | 72 ms | 287 ms |
| `search_shops('', …, bbox => Ghent)`: a box, no place | 5 ms | 17 ms |
| `search_scope_counts('ghent', {15, 30, 60, everywhere})` | 51 ms | 194 ms |

Before the degree-box cut, the default search took about 240 ms at 20,000 shops. A geography `st_dwithin` as the first
cut saved nothing: it costs about as much as the distance itself.

**Limit (ponytail):** "everywhere" and the scope counts measure every published shop. That is fine at Benelux scale
(the spec expects thousands, not hundreds of thousands) and stays well inside the 2 s statement timeout. Past about
50,000 shops, add a GIST index on the public geometry and use it for the radius cut and for the box.

Run it again: `docker exec -i print-shop-atlas-db-1 psql -U postgres -d atlas -q < docs/review/evidence/15-pagination/search-scale.sql`
(change the `generate_series` bound for another size).
