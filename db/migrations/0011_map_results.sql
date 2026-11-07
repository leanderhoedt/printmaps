-- Ticket 20 (FR-005, FR-011, D-028, ADR-0005 §5; TEST-SEAMS S1 viewport cases): results follow the map.
-- 1. A box search never reads every listing. The definer reads shops under its row policy, and a policy keeps any
--    operator that is not leakproof (PostGIS && among them) from being an index condition, so a GIST index on the
--    point would never be used. Instead: exact_lng and exact_lat, the published point of an exact listing as plain
--    numbers (null for every other precision, so no stored private point is copied), behind a btree whose leakproof
--    float comparisons the policy lets through; places by their reference point (GIST; places have no row filter);
--    then each candidate looked up by id through shop_ranking_source (uuid equality is leakproof, so it reaches the
--    primary key past the view's barrier). EXPLAIN as the definer: docs/review/evidence/20-map-results/.
-- 2. Without a place, a box's distances are measured from its centre (FR-011: "place reference point or map centre"),
--    so a view's results are ordered by distance from the middle of what the visitor sees.
-- 3. search_view_city_level: per place, the city-level and hidden listings a view leaves out under the 25% rule
--    (reference point inside, the view smaller than a quarter of the place's land area), under the same filters, so
--    Explore can say "1 more shop in Ghent is listed at city level. Zoom out to include it." Counts never drop silently.
--    view_holds_place is that rule, once, for both functions.
-- Rollback: drop search_view_city_level, view_holds_place, the indexes and the two columns, and recreate 0010's
-- search_shops, in a new migration.
alter table public.shops
  add column exact_lng double precision generated always as
    (case when location_precision = 'exact' then extensions.st_x(location::extensions.geometry) end) stored,
  add column exact_lat double precision generated always as
    (case when location_precision = 'exact' then extensions.st_y(location::extensions.geometry) end) stored;
grant select (exact_lng, exact_lat) on public.shops to ranking_reader;
create index shops_published_exact_point on public.shops (exact_lat, exact_lng)
  where listing_status = 'published' and location_precision = 'exact';
create index shops_published_place on public.shops (place_id) where listing_status = 'published';
create index places_reference_point on public.places using gist (reference_point);

-- ADR-0005 §5 (D-028): a city-level or hidden listing counts in a view only while the view covers at least a quarter
-- of its place's land area (CITY_LEVEL_SHARE in lib/discovery/query.ts, which the map applies to its markers).
create function public.view_holds_place(view_m2 double precision, land_area_km2 double precision)
returns boolean language sql immutable parallel safe set search_path = '' as $$
  select view_m2 >= 0.25 * land_area_km2 * 1e6
$$;
grant execute on function public.view_holds_place(double precision, double precision) to ranking_reader;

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
  -- With a box, only shops whose public geometry is in it can match, found through indexes (point 1): exact listings
  -- by their published point, the others by their place's reference point.
  candidates as (
    select s.id from public.shops s
    where bbox is not null and s.listing_status = 'published' and s.location_precision = 'exact'
      and s.exact_lat between bbox[2] and bbox[4] and s.exact_lng between bbox[1] and bbox[3]
    union all
    select s.id from public.shops s join public.places p on p.id = s.place_id join box on true
    where s.listing_status = 'published' and s.location_precision <> 'exact'
      and p.reference_point operator(extensions.&&) box.env
  ),
  -- The listings a search reads: all of them, or with a box its candidates only, each by id.
  source as (
    select r.* from public.shop_ranking_source r where bbox is null
    union all
    select r.* from public.shop_ranking_source r where r.id = any(array(select id from candidates))
  ),
  scored as (
    select r.id, r.location_precision, p.land_area_km2,
           a.id is not null as anchored,
           r.place_id = a.id as in_place,
           case when anchor.point is not null then
             public.ranking_distance_m(anchor.point, r.location_precision, r.published_point, p.reference_point,
                                       p.land_area_km2)
           end as distance_m,
           trim(regexp_replace(lower(extensions.unaccent('extensions.unaccent', r.name)), '[^a-z0-9]+', ' ', 'g'))
             collate "C" as name_key,
           g.point
    from source r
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
    -- What the distance is measured from: the searched place, or without one the centre of the view (FR-011).
    cross join lateral (
      select coalesce(a.reference_point,
                      (select extensions.st_setsrid(extensions.st_makepoint((west + east) / 2, (south + north) / 2), 4326)
                                ::extensions.geography from box)) as point
    ) anchor
    -- A cheap first cut for a radius, before any distance is measured: the ranking distance is never shorter than the
    -- distance to the public geometry (a disc's mean distance is at least the distance to its centre), and a degree of
    -- latitude is more than 110 km, so nothing outside this box of degrees can be in scope. in_scope decides exactly.
    where (within_km is null or a.reference_point is null or r.place_id = a.id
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
        and (s.location_precision = 'exact' or public.view_holds_place(box.m2, s.land_area_km2))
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

-- What search_shops' scoped step leaves out, by the same tests the other way round: the reference point inside the
-- box (the index finds it, the coordinates decide), the place under a quarter in view. Each place's listings are
-- counted by place id through the view (an equality its barrier lets through to shops_published_place).
create function public.search_view_city_level(bbox double precision[], processes text[] default null,
                                              products text[] default null, finishings text[] default null,
                                              regions text[] default null, in_house boolean default false)
returns table (slug text, place text, land_area_km2 double precision, shops bigint)
language sql stable security definer set search_path = '' as $$
  select p.slug, p.name_en, p.land_area_km2, n.shops
  from public.places p
  cross join (
    select extensions.st_makeenvelope(bbox[1], bbox[2], bbox[3], bbox[4], 4326)::extensions.geography as env
  ) box
  cross join lateral (
    select count(*) as shops from public.shop_ranking_source r
    where r.place_id = p.id and r.location_precision <> 'exact'
      and public.listing_matches(r.id, p.region, processes, products, finishings, regions, in_house)
  ) n
  where bbox is not null
    and p.reference_point operator(extensions.&&) box.env -- through places_reference_point
    and extensions.st_x(p.reference_point::extensions.geometry) between bbox[1] and bbox[3]
    and extensions.st_y(p.reference_point::extensions.geometry) between bbox[2] and bbox[4]
    and not public.view_holds_place(extensions.st_area(box.env), p.land_area_km2)
    and n.shops > 0
  order by p.name_en, p.slug
$$;

grant create on schema public to ranking_reader;
alter function public.search_view_city_level(double precision[], text[], text[], text[], text[], boolean)
  owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function public.search_view_city_level(double precision[], text[], text[], text[], text[], boolean)
  to atlas_public;
