-- Rollback of migration 0051_same_named_places.sql (geo-expansion ticket 03), as a new migration would run it. Dry-run
-- in a rolled-back transaction on a scratch database (atlas_geo03, 2026-11-30). The app must first be back on a build
-- before this lane (lib/gazetteer.ts calls lookup_places with search_country and country_at; facets read place_regions;
-- the app sends region filter values as `<country>:<region>`).
-- 0001's two checks come back only while every place fits them: a place with a code that is not four digits, or with
-- only official_names, loaded after 0051, must go first (the check refuses otherwise, and the rollback stops).
-- official_names, population, source_ref and region_code are dropped last: that loses data, so the owner decides
-- (spec §6); leaving them in place, unread, is the alternative.
begin;
drop function public.lookup_places(text[], text[], text, text);
drop function public.place_within(text[], text, text, text, text);
create function public.lookup_places(inputs text[], prefix_inputs text[] default '{}', country_code text default null)
returns table (input text, id uuid, slug text, country text, name_en text, match text)
language sql stable set search_path = '' set jit = off as $$
  with q as (
    select i.input, bool_or(i.prefix) as prefix, k.key,
           substring(k.key from '^([0-9]{4})(?: ?[a-z]{2})?$') as postal
    from (select u, false from unnest(inputs) as u union all select u, true from unnest(prefix_inputs) as u)
         as i(input, prefix)
    cross join lateral (select public.place_key(i.input) as key) k
    where i.input is not null
    group by i.input, k.key
  ),
  exact as (
    select q.input, m.id, m.slug, m.country, m.name_en, 'postal' as match
    from q cross join lateral (
      select p.id, p.slug, p.country, p.name_en from public.places p
      where p.postal_codes @> array[q.postal] and (country_code is null or p.country = country_code)
      order by p.slug collate "C" limit 20) m
    where q.postal is not null
    union all
    select q.input, m.id, m.slug, m.country, m.name_en, 'name'
    from q cross join lateral (
      select p.id, p.slug, p.country, p.name_en
      from public.place_names n join public.places p on p.id = n.place_id
      where n.key = q.key and (country_code is null or p.country = country_code)
      order by p.slug collate "C" limit 20) m
    where q.postal is null
  )
  select q.input, p.id, p.slug, p.country, p.name_en, 'slug'
  from q join public.places p on p.slug = q.input
  where country_code is null or p.country = country_code
  union all
  select * from exact
  union all
  select q.input, p.id, p.slug, p.country, p.name_en, 'prefix'
  from q cross join lateral (
    select n.slug, n.place_id from public.place_names n
    where n.key >= q.key and n.key < q.key || chr(1114111)
    group by n.slug, n.place_id order by n.slug limit 20) m
  join public.places p on p.id = m.place_id
  where q.prefix and country_code is null and q.postal is null and char_length(q.key) >= 2
    and not exists (select 1 from exact e where e.input = q.input)
$$;
grant execute on function public.lookup_places(text[], text[], text) to atlas_public;

-- 0048's search functions: listing_matches (never changed) gets the region name again.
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
  in_house boolean default false,
  query_text text default null,
  by_tier boolean default false,
  after_tier integer default null,
  client_types text[] default null
)
returns table (id uuid, distance_m double precision, name_key text, total bigint, remaining bigint,
               marker_lng double precision, marker_lat double precision, tier integer)
language sql stable security definer set search_path = '' as $$
  with box as (
    select bbox[1] as west, bbox[2] as south, bbox[3] as east, bbox[4] as north,
           extensions.st_makeenvelope(bbox[1], bbox[2], bbox[3], bbox[4], 4326)::extensions.geography as env,
           extensions.st_area(extensions.st_makeenvelope(bbox[1], bbox[2], bbox[3], bbox[4], 4326)::extensions.geography)
             as m2
    where bbox is not null
  ),
  -- With a box, only shops whose public geometry is in it can match, found through indexes (0011, point 1).
  candidates as (
    select s.id from public.shops s
    where bbox is not null and s.listing_status = 'published' and s.location_precision = 'exact'
      and s.exact_lat between bbox[2] and bbox[4] and s.exact_lng between bbox[1] and bbox[3]
    union all
    select s.id from public.shops s join public.places p on p.id = s.place_id join box on true
    where s.listing_status = 'published' and s.location_precision <> 'exact'
      and p.reference_point operator(extensions.&&) box.env
  ),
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
           k.name_key,
           g.point,
           m.tier
    from source r
    join public.places p on p.id = r.place_id
    cross join lateral (
      select (case when r.location_precision = 'exact' then r.published_point else p.reference_point end)
               ::extensions.geometry as point
    ) g
    cross join lateral (select public.fold_text(r.name) collate "C" as name_key) k
    cross join lateral (
      select case when query_text is not null
                  then public.text_tier((select public.fold_text(query_text)), k.name_key, r.aliases) end as tier
    ) m
    left join (
      select id, reference_point, extensions.st_x(reference_point::extensions.geometry) as lng,
             extensions.st_y(reference_point::extensions.geometry) as lat,
             greatest(within_km, 0) / 110.0 + 0.01 as reach -- degrees of latitude, with room to spare
      from public.places where slug = place_slug
    ) a on true
    cross join lateral (
      select coalesce(a.reference_point,
                      (select extensions.st_setsrid(extensions.st_makepoint((west + east) / 2, (south + north) / 2), 4326)
                                ::extensions.geography from box)) as point
    ) anchor
    where (within_km is null or a.reference_point is null or r.place_id = a.id
           or (abs(extensions.st_y(g.point) - a.lat) <= a.reach
               and abs(extensions.st_x(g.point) - a.lng) <= a.reach / cos(radians(least(abs(a.lat) + a.reach, 89)))))
      and (query_text is null or m.tier is not null)
      and public.listing_matches(r.id, p.region, processes, products, finishings, regions, in_house, client_types)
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
         case when s.location_precision <> 'hidden' then extensions.st_y(s.point) end,
         s.tier
  from scoped s
  where after_id is null
     or (by_name and (s.name_key, s.id) > (after_name_key, after_id))
     or (by_tier and not by_name
         and (coalesce(s.tier, 4), coalesce(s.distance_m, 'infinity'), s.name_key, s.id)
             > (coalesce(after_tier, 4), coalesce(after_distance_m, 'infinity'), after_name_key, after_id))
     or (not by_name and not by_tier and (coalesce(s.distance_m, 'infinity'), s.name_key, s.id)
                                         > (coalesce(after_distance_m, 'infinity'), after_name_key, after_id))
  order by case when by_tier and not by_name then coalesce(s.tier, 4) end,
           case when not by_name then coalesce(s.distance_m, 'infinity') end, s.name_key, s.id
  limit least(greatest(coalesce(result_limit, 50), 1), 50)
$$;

create or replace function public.search_scope_counts(place_slug text, steps_km integer[], processes text[] default null,
                                           products text[] default null, finishings text[] default null,
                                           regions text[] default null, in_house boolean default false,
                                           query_text text default null, client_types text[] default null)
returns table (km integer, shops bigint)
language sql stable security definer set search_path = '' as $$
  select s.km, count(*) filter (where public.in_scope(true, d.in_place, d.distance_m, s.km))
  from (
    select r.place_id = a.id as in_place,
           public.ranking_distance_m(a.reference_point, r.location_precision, r.published_point, p.reference_point,
                                     p.land_area_km2) as distance_m
    from (select id, reference_point from public.places where slug = place_slug) a
    cross join public.shop_ranking_source r
    join public.places p on p.id = r.place_id
    where public.listing_matches(r.id, p.region, processes, products, finishings, regions, in_house, client_types)
      and (query_text is null
           or public.text_tier((select public.fold_text(query_text)), public.fold_text(r.name), r.aliases) is not null)
    offset 0 -- each distance once, not once per step
  ) d
  cross join (select distinct km from unnest(steps_km[1:8]) km) s
  group by s.km
$$;

create or replace function public.search_view_city_level(bbox double precision[], processes text[] default null,
                                              products text[] default null, finishings text[] default null,
                                              regions text[] default null, in_house boolean default false,
                                              query_text text default null, client_types text[] default null)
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
      and public.listing_matches(r.id, p.region, processes, products, finishings, regions, in_house, client_types)
      and (query_text is null
           or public.text_tier((select public.fold_text(query_text)), public.fold_text(r.name), r.aliases) is not null)
  ) n
  where bbox is not null
    and p.reference_point operator(extensions.&&) box.env
    and extensions.st_x(p.reference_point::extensions.geometry) between bbox[1] and bbox[3]
    and extensions.st_y(p.reference_point::extensions.geometry) between bbox[2] and bbox[4]
    and not public.view_holds_place(extensions.st_area(box.env), p.land_area_km2)
    and n.shops > 0
  order by p.name_en, p.slug
$$;

drop function public.place_regions();
drop function public.country_at(double precision, double precision);
drop index public.coverage_areas_boundary;
drop policy "geo reader reads coverage" on public.coverage_areas;
revoke select (country, boundary) on public.coverage_areas from geo_reader;
revoke usage on schema extensions from geo_reader;
-- Roles are cluster-wide: drop geo_reader (NOLOGIN, no right left) only when no other database of the cluster still
-- has 0051, as migrations create roles only when missing.
do $$ begin
  if not exists (select from pg_shdepend d join pg_roles r on r.oid = d.refobjid
                 where r.rolname = 'geo_reader' and d.dbid <> (select oid from pg_database
                                                               where datname = current_database())) then
    drop role geo_reader;
  end if;
end $$;

create or replace function public.place_names_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with wanted as (
    select k.key, c.id as place_id, c.slug from changed c cross join lateral public.place_keys(c) as k(key)
  ), gone as (
    delete from public.place_names n
    where n.place_id in (select c.id from changed c)
      and not exists (select 1 from wanted w where w.place_id = n.place_id and w.key = n.key)
  ), moved as (
    update public.place_names n set slug = w.slug from wanted w
    where n.place_id = w.place_id and n.key = w.key and n.slug <> w.slug
  )
  insert into public.place_names (key, place_id, slug)
  select w.key, w.place_id, w.slug from wanted w
  where not exists (select 1 from public.place_names n where n.place_id = w.place_id and n.key = w.key);
  return null;
end
$$;
create or replace function public.place_keys(place public.places) returns setof text
language sql immutable parallel safe set search_path = '' as $$
  select distinct k.key
  from unnest(array[place.name_en, place.name_nl, place.name_fr, place.name_de] || place.aliases) as u(name)
  cross join lateral (select public.place_key(u.name) as key) k
  where k.key <> ''
$$;
-- The keys from official_names go (place_keys no longer gives them); the population leaves the primary key.
delete from public.place_names n
where not exists (select 1 from public.places p cross join lateral public.place_keys(p) as k(key)
                  where p.id = n.place_id and k.key = n.key);
alter table public.place_names drop constraint place_names_pkey,
  add constraint place_names_pkey primary key (key, place_id) include (slug);
revoke update (population) on public.place_names from place_indexer;
alter table public.place_names drop column population;

drop trigger places_postal_codes_rule on public.places;
drop function public.check_place_postal_codes();
drop function public.postal_fits(text, public.countries);
drop index public.places_country_region;
alter table public.places
  drop constraint places_postal_codes_format,
  add constraint places_postal_codes_format check (
    cardinality(postal_codes) = 0 or array_to_string(postal_codes, ',', 'null') ~ '^[0-9]{4}(,[0-9]{4})*$'),
  drop constraint places_official_name,
  add constraint places_official_name check (num_nonnulls(name_nl, name_fr, name_de) > 0),
  drop constraint places_source_ref_key,
  drop constraint places_official_names_shape,
  drop column official_names,
  drop column population,
  drop column source_ref,
  drop column region_code;
rollback;
