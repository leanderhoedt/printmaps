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
-- The candidates step of search_shops for a 2 km box in Ghent, as the function runs it.
explain (analyze, costs off, timing off, summary off)
with box as (select extensions.st_makeenvelope(3.715, 51.045, 3.735, 51.060, 4326)::extensions.geography as env)
select s.id from public.shops s join box on true
where s.listing_status = 'published' and s.location_precision = 'exact' and s.location operator(extensions.&&) box.env
union all
select s.id from public.shops s join public.places p on p.id = s.place_id join box on true
where s.listing_status = 'published' and s.location_precision <> 'exact'
  and p.reference_point operator(extensions.&&) box.env;
set local role atlas_public;
explain (analyze, costs off, timing on, summary on)
  select * from public.search_shops(place_slug => '', bbox => array[3.715, 51.045, 3.735, 51.060]);
explain (analyze, costs off, timing on, summary on)
  select * from public.search_shops(place_slug => '', bbox => array[2.6, 49.5, 6.4, 51.5]);
rollback;
