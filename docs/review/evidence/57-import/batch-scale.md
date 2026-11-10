# Ticket 57: approving and rolling back at batch size

`public.import_apply` and `public.import_rollback` (migration 0035) for 5,000 rows against the seeded atlas plus 5,000
extra published listings in Ghent (the same setup as `docs/review/evidence/52-import/batch-scale.md`), each row with one
capability. Run in one transaction that is rolled back; nothing stays. Local Docker PostgreSQL 18 with PostGIS,
2026-11-10, Claude.

| Call | Idle machine | Under load (load average about 19, other sessions) |
|---|---|---|
| Apply 5,000 new rows (5,000 drafts) | 784 ms | 1,843 ms; 2,052 ms |
| Apply the same 5,000 rows again (all possible duplicates, skipped) | 175 ms | 233 ms |
| Roll back the 5,000 drafts | (not measured idle) | 2,400 ms |

The first version appended to a jsonb value for every skipped row (quadratic: 2.1 s for 4,775 skips, review round 1);
skips are now gathered in arrays. Rolling back first took over 2 s because four foreign keys that point at a listing had
no index (`shops.merged_into`, `submissions.shop_id`, `submissions.hinted_shop_id`, `shop_revisions.shop_id`); 0035
adds them. Under load the calls still pass the app pool's 2-second statement limit, so `lib/imports/batches.ts` runs
them with up to 30 seconds in their own transaction (a staff action on up to 5,000 rows); every other query keeps 2.

The script (the rollback variant replaces the second apply with `import_rollback` on the first batch):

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
create temp table bench_rows as select jsonb_agg(jsonb_build_object('n', g + 1,
    'name', 'New Shop ' || g, 'website', 'https://new-' || g || '.example/', 'place', 'ghent',
    'postal_code', '9000', 'email', 'info@new-' || g || '.example', 'description', 'A new shop number ' || g,
    'capabilities', jsonb_build_array(jsonb_build_object('term', 'digital', 'provision', 'in_house')))) as j
  from generate_series(1, 5000) g;
set statement_timeout = '60s';
\timing on
select created, jsonb_array_length(skipped) from public.import_apply('c0000000-0000-4000-8000-000000000002',
  'bench-token', '{"name":"Bench source","type":"other","licence":"Bench","acquisition":"Bench run",
  "captured":"2026-11-01","attribution":"Bench","allowedUse":"Rolled back benchmark, nothing stays."}',
  repeat('a', 64), (select j from bench_rows));
-- The same rows again: every one now a possible duplicate of the first batch.
select created, jsonb_array_length(skipped) from public.import_apply('c0000000-0000-4000-8000-000000000002',
  'bench-token', '{"name":"Bench source","type":"other","licence":"Bench","acquisition":"Bench run",
  "captured":"2026-11-01","attribution":"Bench","allowedUse":"Rolled back benchmark, nothing stays."}',
  repeat('b', 64), (select j from bench_rows));
\timing off
rollback;
```
