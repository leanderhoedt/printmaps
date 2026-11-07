-- Ticket 13 (FR-007, AM-01, D-035; TEST-SEAMS S1): the search filters by capability and region. Within a facet any
-- selected term matches (OR), across facets all must (AND); the app expands a group such as Offset into its active
-- terms. In-house only (AM-01) keeps, for each selected facet, only capabilities the shop does in-house, and with no
-- capability selected keeps shops with at least one in-house capability; outsourced and unknown never count then.
-- Only active terms count, as on the public profile (D-035). Evidence level is never a filter. One predicate,
-- listing_matches, decides it for the list (search_shops) and for the counts of each scope step (search_scope_counts),
-- so every count Explore shows equals what it lists. Filters never order: the order is unchanged (FR-011).
-- Rollback: recreate 0008's search_shops and 0006's search_scope_counts with their grants, drop listing_matches and
-- the policies and grants below, in a new migration.
create policy "ranking sees capabilities of published shops" on public.shop_capabilities for select
  to ranking_reader
  using (exists (select 1 from public.shops s where s.id = shop_id and s.listing_status = 'published')
         and exists (select 1 from public.taxonomy_terms t where t.id = term_id and t.active));
grant select (shop_id, term_id, provision) on public.shop_capabilities to ranking_reader;
alter policy "active taxonomy is public" on public.taxonomy_terms to atlas_public, projection_reader, ranking_reader;
grant select (id, active) on public.taxonomy_terms to ranking_reader;

create function public.listing_matches(shop uuid, region text, processes text[], products text[], finishings text[],
                                       regions text[], in_house boolean)
returns boolean language sql stable set search_path = '' as $$
  select (regions is null or region = any(regions))
     and (processes is null or exists (select from public.shop_capabilities c join public.taxonomy_terms t
                                       on t.id = c.term_id and t.active
                                       where c.shop_id = shop and c.term_id = any(processes)
                                         and (not in_house or c.provision = 'in_house')))
     and (products is null or exists (select from public.shop_capabilities c join public.taxonomy_terms t
                                      on t.id = c.term_id and t.active
                                      where c.shop_id = shop and c.term_id = any(products)
                                        and (not in_house or c.provision = 'in_house')))
     and (finishings is null or exists (select from public.shop_capabilities c join public.taxonomy_terms t
                                        on t.id = c.term_id and t.active
                                        where c.shop_id = shop and c.term_id = any(finishings)
                                          and (not in_house or c.provision = 'in_house')))
     and (not in_house or processes is not null or products is not null or finishings is not null
          or exists (select from public.shop_capabilities c join public.taxonomy_terms t on t.id = c.term_id and t.active
                     where c.shop_id = shop and c.provision = 'in_house'))
$$;

drop function public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[]);

create function public.search_shops(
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


drop function public.search_scope_counts(text, integer[]);

-- How many shops each step reaches from a known place, under the same filters. At most eight steps.
create function public.search_scope_counts(place_slug text, steps_km integer[], processes text[] default null,
                                           products text[] default null, finishings text[] default null,
                                           regions text[] default null, in_house boolean default false)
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
    where public.listing_matches(r.id, p.region, processes, products, finishings, regions, in_house)
    offset 0 -- each distance once, not once per step
  ) d
  cross join (select distinct km from unnest(steps_km[1:8]) km) s
  group by s.km
$$;

grant create on schema public to ranking_reader;
alter function public.listing_matches(uuid, text, text[], text[], text[], text[], boolean) owner to ranking_reader;
alter function public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[], text[], text[], text[], text[], boolean) owner to ranking_reader;
alter function public.search_scope_counts(text, integer[], text[], text[], text[], text[], boolean)
  owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function
  public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[], text[], text[], text[], text[], boolean),
  public.search_scope_counts(text, integer[], text[], text[], text[], text[], boolean)
  to atlas_public;
