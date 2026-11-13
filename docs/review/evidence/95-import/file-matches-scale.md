# Ticket 95: duplicates within one file at batch size

`public.import_file_matches` (migration 0036) for 5,000 rows in Ghent: random points over about 10 × 11 km, every 50th
row a "Demo Print House" name, every 7th row one of 10 shared chain websites. The app pool's 2-second statement
limit applies (the dry run calls it); local Docker PostgreSQL 18 with PostGIS, 2026-11-13, Claude, load average about 10.

| Version | Result |
|---|---|
| Similar names compared within one place and the first four characters | cancelled at 2.0 s (names that all start "shop" in one place compare every pair) |
| … and the first eight characters (the landed version) | **330 ms**: 3,675 rows with a match, 37,409 matches |

```sql
set statement_timeout = '2s';
\timing on
select count(*) as rows_with_matches, sum(jsonb_array_length(matches)) as matches
from public.import_file_matches((
  select jsonb_agg(jsonb_build_object('n', g + 1,
    'name', case when g % 50 = 0 then 'Demo Print House ' || (g / 50) else 'Shop ' || md5(g::text) end,
    'website', case when g % 7 = 0 then 'https://chain-' || (g % 70) || '.example/' else 'https://new-' || g || '.example/' end,
    'place', 'ghent', 'lng', 3.65 + random() * 0.15, 'lat', 51.0 + random() * 0.1))
  from generate_series(1, 5000) g));
\timing off
```
