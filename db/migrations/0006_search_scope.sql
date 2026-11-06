-- Ticket 89 (D-045): a place search gets a geographic scope. With a place, a shop is in scope when it is in that place
-- or its ranking distance is within the radius: the published point for exact listings, the place's expected distance
-- for city-level and hidden ones (ADR-0005 §5, amended), never a stored private point. One predicate, in_scope, decides
-- it for the list (search_shops, radius in km, null: everywhere) and for the counts that tell Explore which wider step
-- adds shops (search_scope_counts; a null step counts everywhere). Without a place nothing is filtered and every
-- published shop is listed by name, as before. The order is unchanged. Rollback: recreate 0001's two-argument
-- search_shops and its grant, and drop the two new functions, in a new migration.
create function public.in_scope(anchored boolean, in_place boolean, distance_m double precision, km integer)
returns boolean language sql immutable set search_path = '' as $$
  select km is null or not anchored or in_place or distance_m <= greatest(km, 0) * 1000.0
$$;

drop function public.search_shops(text, integer);

create function public.search_shops(place_slug text, result_limit integer default 50, within_km integer default null)
returns table (id uuid, distance_m double precision, total bigint)
language sql stable security definer set search_path = '' as $$
  select scoped.id, scoped.distance_m, count(*) over () as total
  from (
    select r.id,
           case when a.reference_point is not null then
             public.ranking_distance_m(a.reference_point, r.location_precision, r.published_point, p.reference_point,
                                       p.land_area_km2)
           end as distance_m,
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

-- How many shops each step reaches from a known place (none for an unknown slug). At most eight steps.
create function public.search_scope_counts(place_slug text, steps_km integer[])
returns table (km integer, shops bigint)
language sql stable security definer set search_path = '' as $$
  select s.km,
         count(*) filter (where public.in_scope(true, r.place_id = a.id,
                                                 public.ranking_distance_m(a.reference_point, r.location_precision,
                                                                           r.published_point, p.reference_point,
                                                                           p.land_area_km2),
                                                 s.km))
  from (select id, reference_point from public.places where slug = place_slug) a
  cross join unnest(steps_km[1:8]) s(km)
  cross join public.shop_ranking_source r
  join public.places p on p.id = r.place_id
  group by s.km
$$;

grant execute on function public.in_scope(boolean, boolean, double precision, integer) to ranking_reader;
grant create on schema public to ranking_reader;
alter function public.search_shops(text, integer, integer) owner to ranking_reader;
alter function public.search_scope_counts(text, integer[]) owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function public.search_shops(text, integer, integer), public.search_scope_counts(text, integer[])
  to atlas_public;
