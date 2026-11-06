-- Ticket 89 (D-045): a place search gets a geographic scope. search_shops takes the scope's radius in km (null:
-- everywhere) and also returns how many shops match everywhere, so Explore can offer to widen. With a place, a shop
-- is in scope when it is in that place or its ranking distance is within the radius: the published point for exact
-- listings, the place's expected distance for city-level and hidden ones (ADR-0005), never a stored private point.
-- Without a place the radius means nothing and every published shop is listed by name, as before. The order is
-- unchanged. Rollback: recreate 0001's two-argument function and its grant in a new migration.
drop function public.search_shops(text, integer);

create function public.search_shops(place_slug text, result_limit integer default 50, within_km integer default null)
returns table (id uuid, distance_m double precision, total bigint, everywhere bigint)
language sql stable security definer set search_path = '' as $$
  select scoped.id, scoped.distance_m, count(*) over () as total, scoped.everywhere
  from (
    select r.id,
           case when a.reference_point is not null then
             public.ranking_distance_m(a.reference_point, r.location_precision, r.published_point, p.reference_point,
                                       p.land_area_km2)
           end as distance_m,
           a.id is not null as anchored,
           r.place_id = a.id as in_place,
           trim(regexp_replace(lower(extensions.unaccent('extensions.unaccent', r.name)), '[^a-z0-9]+', ' ', 'g'))
             collate "C" as name_key,
           count(*) over () as everywhere
    from public.shop_ranking_source r
    join public.places p on p.id = r.place_id
    left join (select id, reference_point from public.places where slug = place_slug) a on true
  ) scoped
  where within_km is null or not scoped.anchored or scoped.in_place
     or scoped.distance_m <= greatest(within_km, 0) * 1000.0
  order by scoped.distance_m nulls last, scoped.name_key, scoped.id
  limit least(greatest(coalesce(result_limit, 50), 1), 50)
$$;

grant create on schema public to ranking_reader;
alter function public.search_shops(text, integer, integer) owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function public.search_shops(text, integer, integer) to atlas_public;
