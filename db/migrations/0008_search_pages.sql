-- Ticket 15 (FR-046, FR-008, FR-011; TEST-SEAMS S1): the one search behind the Explore list, the map and /api/shops
-- now pages by keyset, sorts by name on request and can be limited to a box. The order keys are the ranking's own
-- (ADR-0005 §3): ranking distance (none without a place, so last), then normalised name, then id; "name" drops the
-- distance. A page continues strictly after the previous page's last keys, so pages never overlap or repeat a row, even
-- when listings are published or suppressed in between. total counts the whole scope (and box); remaining, the rows from
-- this page on, so a page knows whether another follows.
-- The box is west, south, east, north in longitude/latitude (SRID 4326 order): an exact listing is in it when its
-- published point is; a city-level or hidden one when its place's reference point is and the box covers at least 25% of
-- the place's land area (ADR-0005 §5). Stored private points are never read: shop_ranking_source does not expose them.
-- ponytail: a radius search measures only shops near the place; "everywhere" and the scope counts measure every
-- published shop: tens of milliseconds at 5,000 shops (docs/review/evidence/15-pagination/search-scale.md). Past about
-- 50,000, add a GIST index on the public geometry for the radius cut and the box.
-- Rollback: recreate 0007's search_shops(text, integer, integer) and its grant, in a new migration.
drop function public.search_shops(text, integer, integer);

create function public.search_shops(
  place_slug text,
  result_limit integer default 50,
  within_km integer default null,
  by_name boolean default false,
  after_distance_m double precision default null,
  after_name_key text default null,
  after_id uuid default null,
  bbox double precision[] default null
)
returns table (id uuid, distance_m double precision, name_key text, total bigint, remaining bigint,
               marker_lng double precision, marker_lat double precision)
language sql stable security definer set search_path = '' as $$
  with box as (
    select bbox[1] as west, bbox[2] as south, bbox[3] as east, bbox[4] as north,
           extensions.st_area(extensions.st_makeenvelope(bbox[1], bbox[2], bbox[3], bbox[4], 4326)::extensions.geography)
             as m2
    where bbox is not null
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
    where within_km is null or a.reference_point is null or r.place_id = a.id
       or (abs(extensions.st_y(g.point) - a.lat) <= a.reach
           and abs(extensions.st_x(g.point) - a.lng) <= a.reach / cos(radians(least(abs(a.lat) + a.reach, 89))))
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

grant create on schema public to ranking_reader;
alter function public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[])
  owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function
  public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[])
  to atlas_public;
