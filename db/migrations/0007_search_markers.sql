-- Ticket 11 (ADR-0005 §1, §4, FR-014): search_shops also returns where each result's map marker goes, so the map draws
-- the current results only and decides nothing about precision itself. An exact listing: its published point. A
-- city-level listing: its place's public reference point, never its stored point. A hidden listing: no marker. The
-- order, the scope and the other columns are unchanged (0006). Rollback: recreate 0006's search_shops in a new
-- migration.
drop function public.search_shops(text, integer, integer);

create function public.search_shops(place_slug text, result_limit integer default 50, within_km integer default null)
returns table (id uuid, distance_m double precision, total bigint, marker_lng double precision,
               marker_lat double precision)
language sql stable security definer set search_path = '' as $$
  select scoped.id, scoped.distance_m, count(*) over () as total,
         extensions.st_x(scoped.marker::extensions.geometry), extensions.st_y(scoped.marker::extensions.geometry)
  from (
    select r.id,
           case when a.reference_point is not null then
             public.ranking_distance_m(a.reference_point, r.location_precision, r.published_point, p.reference_point,
                                       p.land_area_km2)
           end as distance_m,
           case r.location_precision
             when 'exact' then r.published_point
             when 'city' then p.reference_point
           end as marker,
           a.id is not null as anchored,
           r.place_id = a.id as in_place,
           trim(regexp_replace(lower(extensions.unaccent('extensions.unaccent', r.name)), '[^a-z0-9]+', ' ', 'g'))
             collate "C" as name_key
    from public.shop_ranking_source r
    join public.places p on p.id = r.place_id
    left join (select id, reference_point from public.places where slug = place_slug) a on true
  ) scoped
  where public.in_scope(scoped.anchored, scoped.in_place, scoped.distance_m, within_km)
  order by scoped.distance_m nulls last, scoped.name_key, scoped.id
  limit least(greatest(coalesce(result_limit, 50), 1), 50)
$$;

grant create on schema public to ranking_reader;
alter function public.search_shops(text, integer, integer) owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function public.search_shops(text, integer, integer) to atlas_public;
