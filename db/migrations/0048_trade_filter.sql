-- Ticket 62 (FR-007, spec §3 client type, COPY §5 "Serves the trade (as reported)"; owner ruling 2026-11-29,
-- docs/review/OWNER-ADR-0012-APPROVAL-2026-11-29.md §13; TEST-SEAMS S1): the search filters by a reported client type.
-- `client_types` holds client-type term ids (today only `trade`); a shop matches when it reports one of them (OR within
-- the facet) through an active term, ANDed with every other filter, as 0010's facets are. A client type is who a shop
-- accepts work from, not a capability: its row's provision is never read, and in-house only, with no capability
-- selected, now counts only process, product and finishing rows (ranking_reader reads the term's kind for that). Every
-- search function takes the new argument last, with a null default, so a call without it is unchanged; the scope counts
-- and the city-level notes apply it too, so every count Explore shows is what it lists. Filters never order (FR-011).
-- Rollback, in a new migration: drop these four functions, recreate 0010's listing_matches and 0022's search_shops,
-- search_scope_counts and search_view_city_level with their owners and grants, and revoke select (kind) on
-- public.taxonomy_terms from ranking_reader.

grant select (kind) on public.taxonomy_terms to ranking_reader;

drop function public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[],
                                  text[], text[], text[], text[], boolean, text, boolean, integer);
drop function public.search_scope_counts(text, integer[], text[], text[], text[], text[], boolean, text);
drop function public.search_view_city_level(double precision[], text[], text[], text[], text[], boolean, text);
drop function public.listing_matches(uuid, text, text[], text[], text[], text[], boolean);

create function public.listing_matches(shop uuid, region text, processes text[], products text[], finishings text[],
                                       regions text[], in_house boolean, client_types text[])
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
     and (client_types is null or exists (select from public.shop_capabilities c join public.taxonomy_terms t
                                          on t.id = c.term_id and t.active and t.kind = 'client_type'
                                          where c.shop_id = shop and c.term_id = any(client_types)))
     and (not in_house or processes is not null or products is not null or finishings is not null
          or exists (select from public.shop_capabilities c join public.taxonomy_terms t
                     on t.id = c.term_id and t.active and t.kind <> 'client_type'
                     where c.shop_id = shop and c.provision = 'in_house'))
$$;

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

create function public.search_scope_counts(place_slug text, steps_km integer[], processes text[] default null,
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

create function public.search_view_city_level(bbox double precision[], processes text[] default null,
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

grant create on schema public to ranking_reader;
alter function public.listing_matches(uuid, text, text[], text[], text[], text[], boolean, text[]) owner to ranking_reader;
alter function public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[],
                                   text[], text[], text[], text[], boolean, text, boolean, integer, text[])
  owner to ranking_reader;
alter function public.search_scope_counts(text, integer[], text[], text[], text[], text[], boolean, text, text[])
  owner to ranking_reader;
alter function public.search_view_city_level(double precision[], text[], text[], text[], text[], boolean, text, text[])
  owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function
  public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[], text[], text[],
                      text[], text[], boolean, text, boolean, integer, text[]),
  public.search_scope_counts(text, integer[], text[], text[], text[], text[], boolean, text, text[]),
  public.search_view_city_level(double precision[], text[], text[], text[], text[], boolean, text, text[])
  to atlas_public;
