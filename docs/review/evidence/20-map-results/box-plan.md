# Box searches use the indexes (ticket 20)

Ticket 20 asks that panning never triggers a full-table scan. `search_shops` (migration 0011) finds a box's candidates first, through two indexes: the GIST index on published exact points (`shops_published_exact_location`) and the published-shops index by place (`shops_published_place`), reached from the places whose reference point is in the box. `box-plan.sql` inserts 20,000 synthetic published shops in one transaction, shows the plan and the timing as `atlas_public`, and rolls back.

Local stack, 2026-11-07, Postgres 18.6, PostGIS 3.7.0, load average about 7. The local gazetteer has 4 Belgian places, so the synthetic shops sit within half a kilometre of those 4 centres. A box around Ghent's centre therefore holds about a quarter of them (5,008): a worst case for a city-sized view.

The candidates step for a 2 km box in Ghent:

```
Append (actual rows=5008)
  -> Nested Loop (actual rows=3340)
       -> Index Scan using shops_published_exact_location on shops s
            Index Cond: (location && box.env)
  -> Nested Loop (actual rows=1668)
       -> Seq Scan on places p (actual rows=5)        -- 5 places locally; the GIST index on reference_point at scale
       -> Bitmap Heap Scan on shops s_1
            -> Bitmap Index Scan on shops_published_place
                 Index Cond: (place_id = p.id)
```

| Query (as `atlas_public`) | 20,000 shops |
|---|---|
| `search_shops(place_slug => '', bbox => 2 km box in Ghent)` (5,008 candidates) | 78 ms |
| `search_shops(place_slug => '', bbox => all of Belgium)` (the widest box the API allows covers every shop) | 304 ms |

With the full gazetteer, a city box holds far fewer candidates than this clustered fixture, and the places step uses `places_reference_point` instead of reading 5 rows. The widest box is capped at 25 square degrees (`/api/shops`, docs/03), and a map zoomed out that far shows clusters, not a list worth paging.
