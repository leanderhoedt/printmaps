\timing off
begin;
-- 20,000 synthetic published shops near the gazetteer's places, a third city-level, one in ten with an alias; rolled
-- back below. Names share five trade words, so a common word matches thousands (the worst case for ordering).
insert into public.shops (slug, name, aliases, place_id, location, location_precision, listing_status, is_demo)
select 'scale-' || g,
       'Scale ' || (array['Drukkerij', 'Imprimerie', 'Print', 'Studio', 'Atelier'])[g % 5 + 1] || ' ' || g,
       case when g % 10 = 0 then array['Former Name ' || g] else '{}' end,
       pl.id,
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
-- A name that matches nothing: every published shop is read and folded once.
explain (analyze, costs off, timing on, summary on)
  select * from public.search_shops('', 50, query_text => 'Zzyzx Qwrt', by_tier => true);
-- One exact name, everywhere.
explain (analyze, costs off, timing on, summary on)
  select * from public.search_shops('', 50, query_text => 'Scale Studio 12345', by_tier => true);
-- A common word: a fifth of the shops match at the start of a word, all ordered.
explain (analyze, costs off, timing on, summary on)
  select * from public.search_shops('', 50, query_text => 'drukkerij', by_tier => true);
-- The default Explore scope with text.
explain (analyze, costs off, timing on, summary on)
  select * from public.search_shops('ghent', 50, 15, query_text => 'drukkerij', by_tier => true);
explain (analyze, costs off, timing on, summary on)
  select * from public.search_scope_counts('ghent', array[15, 30, 60, null]::integer[], query_text => 'drukkerij');
rollback;
