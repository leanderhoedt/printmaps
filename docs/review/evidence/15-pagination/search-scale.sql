\timing off
begin;
-- 20,000 synthetic published shops spread over Belgium's bounding box, a third city-level; rolled back below.
insert into public.shops (slug, name, place_id, location, location_precision, listing_status, is_demo)
select 'scale-' || g, 'Scale Shop ' || g, pl.id,
       extensions.st_setsrid(extensions.st_makepoint(
         extensions.st_x(pl.reference_point::extensions.geometry) + (random() - 0.5) * 0.01,
         extensions.st_y(pl.reference_point::extensions.geometry) + (random() - 0.5) * 0.01), 4326)::extensions.geography,
       case when g % 3 = 0 then 'city' else 'exact' end::public.location_precision, 'published', true
from generate_series(1, 20000) g
cross join lateral (select id, reference_point from public.places where reference_point is not null and land_area_km2 > 0 and country = 'BE'
                    order by id offset (g % (select count(*) from public.places where reference_point is not null and country = 'BE') )
                    limit 1) pl;
analyze public.shops;
set local role atlas_public;
explain (analyze, costs off, timing on, summary on)
  select * from public.search_shops('ghent', 50, 15);
explain (analyze, costs off, timing on, summary on)
  select * from public.search_shops('ghent', 50, null, true);
explain (analyze, costs off, timing on, summary on)
  select * from public.search_shops('', 50, null, false, null, null, null, array[3.65, 51.0, 3.8, 51.1]);
explain (analyze, costs off, timing on, summary on)
  select * from public.search_scope_counts('ghent', array[15, 30, 60, null]::integer[]);
rollback;
