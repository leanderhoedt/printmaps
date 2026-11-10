# Ticket 52: the dry run at batch size

`public.import_check` (migration 0034) for 5,000 rows against the seeded atlas plus 5,000 extra published listings in
Ghent (random points over about 10 × 11 km, so each row has about three neighbours within 150 m; every tenth row has a
listing's name, every seventh its website), with the app pool's 2-second statement limit. Run in one transaction that
is rolled back; nothing stays.

| Version | Result |
|---|---|
| One `duplicate_candidates` call per row (first version) | not measured at this size; each call scans every listing (0028's ponytail note) |
| Set-based, answers gathered with a subquery per row | cancelled at 2.0 s (`EXPLAIN ANALYZE` without the limit: 5.66 s, 3 scans of 16,099 candidates per row) |
| Set-based, answers gathered once per row (the landed version) | **257 ms**: 5,000 rows, 16,244 candidates |

Local Docker PostgreSQL 18 with PostGIS, 2026-11-10, Claude. The script:

```sql
begin;
insert into public.shops (slug, name, place_id, website, location, location_precision, listing_status)
select 'bench-' || g, 'Bench Print ' || g || ' BV', p.id, 'https://bench-' || g || '.example/',
       extensions.st_point(3.65 + random() * 0.15, 51.0 + random() * 0.1, 4326)::extensions.geography, 'exact',
       'published'
from generate_series(1, 5000) g, public.places p where p.slug = 'ghent';
insert into auth.session ("expiresAt", "createdAt", token, "userId")
values (now() + interval '1 day', now(), 'bench-token', 'c0000000-0000-4000-8000-000000000002');
insert into public.staff_factors (user_id, secret_ciphertext, registered_at)
values ('c0000000-0000-4000-8000-000000000002', 'sealed', now())
on conflict (user_id) do update set registered_at = excluded.registered_at;
insert into public.staff_step_ups (session_id, user_id, factor_id)
select s.id, s."userId", f.id from auth.session s, public.staff_factors f
where s.token = 'bench-token' and f.user_id = s."userId";
analyze public.shops;
set statement_timeout = '2s';
\timing on
select count(*), sum(jsonb_array_length(candidates)) as candidates
from public.import_check('c0000000-0000-4000-8000-000000000002', 'bench-token', (
  select jsonb_agg(jsonb_build_object('n', g + 1,
    'name', case when g % 10 = 0 then 'Bench Print ' || g else 'New Shop ' || g end,
    'website', case when g % 7 = 0 then 'https://bench-' || g || '.example/' else 'https://new-' || g || '.example/' end,
    'place', 'ghent', 'postal_code', '9000', 'lng', 3.65 + random() * 0.15, 'lat', 51.0 + random() * 0.1,
    'email', 'info@new-' || g || '.example', 'description', 'A new shop number ' || g))
  from generate_series(1, 5000) g));
\timing off
rollback;
```
