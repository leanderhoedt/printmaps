# Box searches use the indexes (ticket 20)

Ticket 20 asks that panning never triggers a full-table scan. `box-plan.sql` inserts 20,000 synthetic published shops (a third city-level) in one transaction. It then logs, through `auto_explain` with nested statements, the plans that `search_shops` and `search_view_city_level` run as their definer (`ranking_reader`, under its row policy), and rolls back.

**A first version was wrong.** Its EXPLAIN ran the candidates query as `postgres`, which skips row security. Run as the definer, that version read every published listing twice. The definer's policy (`listing_status = 'published'`) keeps any operator that is not leakproof from being an index condition, and PostGIS `&&` is not leakproof. So the GIST index on the exact points was never used, and `r.id in (candidates)` filtered the whole view. The code review found this (2026-11-07). Migration 0011 now does three things:

- exact listings: `exact_lat`/`exact_lng`, the published point as plain numbers (null for city-level and hidden listings), behind a btree, `shops_published_exact_point`. Float comparisons are leakproof.
- the others: places by reference point (GIST, `places_reference_point`; places have no row filter), then their listings by `shops_published_place`.
- the candidates through the view by `id = any(…)`. uuid equality is leakproof, so it reaches `shops_pkey` past the view's barrier.

Local stack, 2026-11-07, Postgres 18.6, PostGIS 3.7.0, load average about 4. The local gazetteer has 4 Belgian places, so the synthetic shops sit within half a kilometre of those 4 centres. A box around Ghent's centre therefore holds about a quarter of them (5,008), a worst case for a city-sized view.

## Case 1: a 2 km box in Ghent, as the definer runs it (trimmed)

```
Bitmap Heap Scan on shops s_3 (actual rows=5008)                     -- shop_ranking_source, by id
  InitPlan 6                                                         -- the candidates
    -> Append (actual rows=5008)
         -> Bitmap Heap Scan on shops s_1 (actual rows=3340)
              -> Bitmap Index Scan on shops_published_exact_point
                   Index Cond: exact_lat >= 51.045 AND exact_lat <= 51.06 AND exact_lng >= 3.715 AND exact_lng <= 3.735
         -> Nested Loop (actual rows=1668)
              -> Index Scan using places_reference_point on places p
                   Index Cond: (reference_point && box.env)
              -> Index Scan using shops_published_place on shops s_2
                   Index Cond: (place_id = p.id)
  -> Bitmap Index Scan on shops_pkey (actual rows=5008)
       Index Cond: (id = ANY ((InitPlan 6).col1))
```

No step reads a listing outside the box. `search_view_city_level` (case 3) finds the places through `places_reference_point` and counts each one's listings through `shops_published_place`.

| Function body, as the definer (20,000 shops) | Rows read | Time |
|---|---|---|
| 1. `search_shops`, a 2 km box in Ghent, no place | the 5,008 candidates | 123 ms |
| 2. `search_shops`, all of Belgium (the widest box a search takes, 25 square degrees) | every shop, all in the box | 564 ms |
| 3. `search_view_city_level`, a 30 km² view in Ghent | Ghent's listings | 20 ms |
| 4. `search_shops('ghent', within 15 km)`, no box | every published listing, as before (the box branch is a one-time filter) | 312 ms |

## Before and after, on ticket 15's fixture

These runs came back to back, with migration 0010's function swapped in for the first run inside a rolled-back transaction (`docs/review/evidence/15-pagination/search-scale.sql`, 20,000 shops):

| Query | 0010 | 0011 |
|---|---|---|
| `search_shops('ghent', 50, 15)` | 320 ms | 357 ms |
| `search_shops('ghent', 50, null, true)` | 515 ms | 529 ms |
| `search_shops('', …, bbox => Ghent)` | 247 ms | 143 ms |
| `search_scope_counts` (unchanged) | 425 ms | 431 ms |

The searches without a box do not change, and the box search is faster. All of them are slower than ticket 15's own figures (82, 287, 17 and 194 ms). Ticket 15 measured before ticket 13 added `listing_matches`, which runs once per row even without filters. That is the likely cause, but it was not measured here. It is recorded in STATUS as a follow-up.
