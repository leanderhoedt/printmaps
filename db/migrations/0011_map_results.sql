-- Ticket 20 (FR-005, FR-011, D-028, ADR-0005 §5; TEST-SEAMS S1 viewport cases): results follow the map.
-- 1. A box search never reads every listing: GIST indexes on the published exact points and on the places' reference
--    points, and search_shops finds a box's candidates through them before anything else (EXPLAIN in
--    docs/review/evidence/20-map-results/). Same signature, so owner and grants stay.
-- 2. search_view_city_level: per place, the city-level and hidden listings a view leaves out under the 25% rule
--    (reference point inside, the view smaller than a quarter of the place's land area), under the same filters, so
--    Explore can say "1 more shop in Ghent is listed at city level. Zoom out to include it." Counts never drop silently.
-- Rollback: drop search_view_city_level and the three indexes, and recreate 0010's search_shops, in a new migration.
create index shops_published_exact_location on public.shops using gist (location)
  where listing_status = 'published' and location_precision = 'exact';
create index shops_published_place on public.shops (place_id) where listing_status = 'published';
create index places_reference_point on public.places using gist (reference_point);

create or replace function public.search_shops(
  place_slug text,
  result_limit integer default 50,
  within_km integer default null,
  by_name boolean default false,
  after_distance_m double precision default null,
  after_name_key text default null,
  after_id uuid default null,
  bbox double precision[] default null,
  processes text[] default null,
  products text[] default null,
  finishings text[] default null,
  regions text[] default null,
  in_house boolean default false
)
returns table (id uuid, distance_m double precision, name_key text, total bigint, remaining bigint,
               marker_lng double precision, marker_lat double precision)
language sql stable security definer set search_path = '' as $$
  with box as (
    select bbox[1] as west, bbox[2] as south, bbox[3] as east, bbox[4] as north,
           extensions.st_makeenvelope(bbox[1], bbox[2], bbox[3], bbox[4], 4326)::extensions.geography as env,
           extensions.st_area(extensions.st_makeenvelope(bbox[1], bbox[2], bbox[3], bbox[4], 4326)::extensions.geography)
             as m2
    where bbox is not null
  ),
  -- With a box, only shops whose public geometry is in it can match: found through the GIST indexes, never by reading
  -- every listing (ticket 20). Exact listings by their point, the others by their place's reference point.
  candidates as (
    select s.id from public.shops s join box on true
    where s.listing_status = 'published' and s.location_precision = 'exact' and s.location operator(extensions.&&) box.env
    union all
    select s.id from public.shops s join public.places p on p.id = s.place_id join box on true
    where s.listing_status = 'published' and s.location_precision <> 'exact'
      and p.reference_point operator(extensions.&&) box.env
  ),
  scored as (
    select r.id, r.location_precision, p.land_area_km2,
           a.id is not null as anchored,
           r.place_id = a.id as in_place,
           case when a.reference_point is not null then
             public.ranking_distance_m(a.reference_point, r.location_precision, r.published_point, p.reference_point,
                                       p.land_area_km2)
           end as distance_m,
           trim(regexp_replace(lower(extensions.unaccent('extensions.unaccent', r.name)), '[^a-z0-9]+', ' ', 'g'))
             collate "C" as name_key,
           g.point
    from public.shop_ranking_source r
    join public.places p on p.id = r.place_id
    -- The public geometry: what the radius and the box test and, except for a hidden listing, where the marker sits.
    cross join lateral (
      select (case when r.location_precision = 'exact' then r.published_point else p.reference_point end)
               ::extensions.geometry as point
    ) g
    left join (
      select id, reference_point, extensions.st_x(reference_point::extensions.geometry) as lng,
             extensions.st_y(reference_point::extensions.geometry) as lat,
             greatest(within_km, 0) / 110.0 + 0.01 as reach -- degrees of latitude, with room to spare
      from public.places where slug = place_slug
    ) a on true
    -- A cheap first cut for a radius, before any distance is measured: the ranking distance is never shorter than the
    -- distance to the public geometry (a disc's mean distance is at least the distance to its centre), and a degree of
    -- latitude is more than 110 km, so nothing outside this box of degrees can be in scope. in_scope decides exactly.
    where (bbox is null or r.id in (select id from candidates))
      and (within_km is null or a.reference_point is null or r.place_id = a.id
           or (abs(extensions.st_y(g.point) - a.lat) <= a.reach
               and abs(extensions.st_x(g.point) - a.lng) <= a.reach / cos(radians(least(abs(a.lat) + a.reach, 89)))))
      and public.listing_matches(r.id, p.region, processes, products, finishings, regions, in_house)
  ),
  scoped as (
    select s.* from scored s left join box on true
    where public.in_scope(s.anchored, s.in_place, s.distance_m, within_km)
      and (box.west is null or (
        extensions.st_x(s.point) between box.west and box.east
        and extensions.st_y(s.point) between box.south and box.north
        and (s.location_precision = 'exact' or box.m2 >= 0.25 * s.land_area_km2 * 1e6)
      ))
  )
  select s.id, s.distance_m, s.name_key, (select count(*) from scoped), count(*) over (),
         case when s.location_precision <> 'hidden' then extensions.st_x(s.point) end,
         case when s.location_precision <> 'hidden' then extensions.st_y(s.point) end
  from scoped s
  where after_id is null
     or (by_name and (s.name_key, s.id) > (after_name_key, after_id))
     or (not by_name and (coalesce(s.distance_m, 'infinity'), s.name_key, s.id)
                         > (coalesce(after_distance_m, 'infinity'), after_name_key, after_id))
  order by case when not by_name then coalesce(s.distance_m, 'infinity') end, s.name_key, s.id
  limit least(greatest(coalesce(result_limit, 50), 1), 50)
$$;



create function public.search_view_city_level(bbox double precision[], processes text[] default null,
                                              products text[] default null, finishings text[] default null,
                                              regions text[] default null, in_house boolean default false)
returns table (place text, land_area_km2 double precision, lng double precision, lat double precision, shops bigint)
language sql stable security definer set search_path = '' as $$
  select p.name_en, p.land_area_km2, extensions.st_x(p.reference_point::extensions.geometry),
         extensions.st_y(p.reference_point::extensions.geometry), count(*)
  from public.shop_ranking_source r
  join public.places p on p.id = r.place_id
  where bbox is not null and r.location_precision <> 'exact'
    and extensions.st_x(p.reference_point::extensions.geometry) between bbox[1] and bbox[3]
    and extensions.st_y(p.reference_point::extensions.geometry) between bbox[2] and bbox[4]
    and extensions.st_area(extensions.st_makeenvelope(bbox[1], bbox[2], bbox[3], bbox[4], 4326)::extensions.geography)
        < 0.25 * p.land_area_km2 * 1e6
    and public.listing_matches(r.id, p.region, processes, products, finishings, regions, in_house)
  group by p.id, p.name_en, p.land_area_km2, p.reference_point
  order by p.name_en
$$;

grant create on schema public to ranking_reader;
alter function public.search_view_city_level(double precision[], text[], text[], text[], text[], boolean)
  owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function public.search_view_city_level(double precision[], text[], text[], text[], text[], boolean)
  to atlas_public;
