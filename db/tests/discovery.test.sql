-- Ticket 08 / ADR-0005: the expected-distance factor matches docs/review/tools/expected-distance.py, and the exact
-- distance is the great-circle distance. Runs as the migration owner inside a transaction (ported to the Neon schema in ticket 81).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
select plan(7);

select ok(abs(public.expected_distance_factor(0) - 2.0 / 3) < 1e-4, 'f(0) = 2/3');
select ok(abs(public.expected_distance_factor(1) - 32 / (9 * pi())) < 1e-4, 'f(1) = 32/(9π)');
select ok(abs(public.expected_distance_factor(3) - (3 + 1.0 / 24)) < 2e-3, 'f(3) matches the asymptote u + 1/(8u)');
select ok(abs(public.expected_distance_factor(0.55) - (0.78967 + 0.84248) / 2) < 1e-4, 'f interpolates between steps');
select ok(
  abs(public.ranking_distance_m(st_point(3.72, 51.05, 4326)::geography, 'exact', st_point(3.73, 51.05, 4326)::geography,
                                null, null)
      - st_distance(st_point(3.72, 51.05, 4326)::geography, st_point(3.73, 51.05, 4326)::geography)) < 1e-6,
  'an exact listing ranks by its great-circle distance');

select ok((select count(*) from public.shop_capabilities c join public.shops s on s.id = c.shop_id
           where s.listing_status <> 'published') > 0,
  'the fixtures hold capabilities of unpublished shops, so the next check means something');
set local role ranking_reader;
create temporary table tap_ranking_caps as
  select count(*)::int as n from public.shop_capabilities c
  where not exists (select 1 from public.shops s where s.id = c.shop_id);
reset role;
select is((select n from tap_ranking_caps), 0,
  'ranking_reader reads capabilities of published shops only (ticket 13): none whose shop it cannot see');

select * from finish();
rollback;
