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

## After the standards review (2026-11-13)

The function now takes the editor's session (staff only, 5,000 rows at most, as `import_check`). A shared website or
name is found by a window over the five nearest earlier rows instead of a join, and each row lists at most its ten
nearest earlier matches. Same machine, load average about 14; the staff check stubbed inside a rolled-back
transaction so the function could be timed alone (`2 s` limit).

| File | Before | After |
|---|---|---|
| 5,000 mixed rows (the query above) | 330 ms, 37,409 matches | **184 ms**, 11,786 matches (capped) |
| 1,000 rows, one website | 686 ms, 499,500 matches | **29 ms**, 4,985 |
| 5,000 rows, one website | cancelled at 2.0 s | **116 ms**, 24,985 |
| 1,000 rows at one point | - | 362 ms, 9,945 |
| 2,000 rows at one point | - | 1,335 ms, 19,945 |
| 1,000 rows named "Copy Center <n>" in one place | - | 766 ms, 9,945 |

Ceiling: nearby points and similar names are still compared pair by pair, so a file with more than about 2,000 rows at
one point, or with thousands of near-identical names in one place, passes the dry run's 2 s limit and the check reports
the import as unavailable. Split such a file; window those comparisons too if real files are like that.
