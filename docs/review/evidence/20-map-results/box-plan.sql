-- Ticket 20: how a box search finds its shops, with 20,000 synthetic published shops (rolled back). Run with
--   docker exec -i print-shop-atlas-db-1 psql -U postgres -d atlas -q < docs/review/evidence/20-map-results/box-plan.sql
begin;
insert into public.shops (slug, name, place_id, location, location_precision, listing_status, is_demo)
select 'scale-' || g, 'Scale Shop ' || g, pl.id,
       extensions.st_setsrid(extensions.st_makepoint(
         extensions.st_x(pl.reference_point::extensions.geometry) + (random() - 0.5) * 0.01,
         extensions.st_y(pl.reference_point::extensions.geometry) + (random() - 0.5) * 0.01), 4326)::extensions.geography,
       case when g % 3 = 0 then 'city' else 'exact' end::public.location_precision, 'published', true
from generate_series(1, 20000) g
cross join lateral (select id, reference_point from public.places where reference_point is not null and land_area_km2 > 0
                    and country = 'BE'
                    order by id offset (g % (select count(*) from public.places where reference_point is not null and country = 'BE'))
                    limit 1) pl;
analyze public.shops;
-- The plans search_shops and search_view_city_level run, as their definer runs them: auto_explain logs each function
-- body's statement with its plan (nested statements over 1 ms, so the per-row helpers stay out).
load 'auto_explain';
set auto_explain.log_min_duration = 1;
set auto_explain.log_nested_statements = on;
set auto_explain.log_analyze = on;
set auto_explain.log_timing = off;
set auto_explain.log_level = notice;
set client_min_messages = notice;
set local role atlas_public;
\echo '== 1. a 2 km box in Ghent'
select count(*) from public.search_shops(place_slug => '', bbox => array[3.715, 51.045, 3.735, 51.060]);
\echo '== 2. the widest box a search takes: all of Belgium'
select count(*) from public.search_shops(place_slug => '', bbox => array[2.6, 49.5, 6.4, 51.5]);
\echo '== 3. what a 30 km2 view in Ghent leaves out'
select * from public.search_view_city_level(bbox => array[3.680, 51.029, 3.770, 51.079]);
\echo '== 4. no box: Ghent within 15 km, as before ticket 20'
select count(*) from public.search_shops(place_slug => 'ghent', within_km => 15);
rollback;
