-- Ticket 12 (FR-006, FR-011 "with text", ADR-0005 §3; TEST-SEAMS S1): a shop is found by its name or an alias. With
-- text, a search keeps only the listings whose name or an alias matches, and relevance orders them by how well:
--   0 the whole name or alias, 1 its beginning, 2 the beginning of one of its words, 3 trigram similarity ≥ 0.3,
-- each compared after accent and case folding (fold_text: "Démo" = "demo"), then by distance to the anchor, normalised
-- name and id, as without text. Tier 2 reads "prefix" for a name that does not start with the word typed ("studio"
-- finds Demo Riso Studio 02); it ranks below a whole-name prefix (D-056). The text is compared as a value, never as a
-- pattern (starts_with, strpos), so % and _ match only themselves. The app rejects text over 100 characters or without
-- two letters or digits (lib/discovery); text that still folds to fewer than 2 or more than 100 characters (another
-- script, say) matches nothing here. Shops get aliases (spec §2: a
-- former or trading name), at most 10, read only through shop_ranking_source. The tier joins the keyset, so text pages
-- continue as the others do; the scope counts and the city-level notes take the same text, so every count Explore shows
-- is what it lists.
-- The text is folded once per search (an uncorrelated subquery) and each name once per row; at 20,000 shops a text
-- search without a place reads them all: docs/review/evidence/12-text-search/search-scale.md.
-- Rollback: recreate 0011's search_shops and search_view_city_level and 0010's search_scope_counts with their owners
-- and grants, 0001's shop_ranking_source, drop text_tier and fold_text, the aliases column and pg_trgm, in a new
-- migration.

create extension if not exists pg_trgm with schema extensions;

alter table public.shops add column aliases text[] not null default '{}'
  constraint shops_aliases check (cardinality(aliases) <= 10 and array_position(aliases, null) is null
                                  and coalesce(char_length(array_to_string(aliases, '')), 0) <= 1000);
grant select (aliases) on public.shops to ranking_reader;
-- pg_trgm comes after the baseline's default privileges, so its functions are not executable by PUBLIC.
grant execute on function extensions.similarity(text, text) to ranking_reader;

create or replace view public.shop_ranking_source with (security_barrier = true) as
select s.id, s.name, s.place_id, s.location_precision,
       case when s.location_precision = 'exact' then s.location end as published_point,
       s.aliases
from public.shops s
where s.listing_status = 'published';

-- The normalised name the order and the keyset use (name_key): unaccented, lower-case ASCII letters and digits, single
-- spaces. Also the text's folding.
create function public.fold_text(name text) returns text
language sql stable parallel safe set search_path = '' as $$
  select trim(regexp_replace(lower(extensions.unaccent('extensions.unaccent', name)), '[^a-z0-9]+', ' ', 'g'))
$$;

-- How well a folded text matches a name (already folded) or any of its aliases: the best tier, or null for no match.
create function public.text_tier(folded text, name_key text, aliases text[]) returns integer
language sql stable parallel safe set search_path = '' as $$
  select min(case when k = folded then 0
                  when starts_with(k, folded) then 1
                  when strpos(' ' || k, ' ' || folded) > 0 then 2
                  when extensions.similarity(k, folded) >= 0.3 then 3 end)
  from (select name_key as k union all select public.fold_text(a) from unnest(aliases) a) keys
  where char_length(folded) between 2 and 100
$$;

drop function public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[],
                                  text[], text[], text[], text[], boolean);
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
  after_tier integer default null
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

drop function public.search_scope_counts(text, integer[], text[], text[], text[], text[], boolean);
create function public.search_scope_counts(place_slug text, steps_km integer[], processes text[] default null,
                                           products text[] default null, finishings text[] default null,
                                           regions text[] default null, in_house boolean default false,
                                           query_text text default null)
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
      and (query_text is null
           or public.text_tier((select public.fold_text(query_text)), public.fold_text(r.name), r.aliases) is not null)
    offset 0 -- each distance once, not once per step
  ) d
  cross join (select distinct km from unnest(steps_km[1:8]) km) s
  group by s.km
$$;

drop function public.search_view_city_level(double precision[], text[], text[], text[], text[], boolean);
create function public.search_view_city_level(bbox double precision[], processes text[] default null,
                                              products text[] default null, finishings text[] default null,
                                              regions text[] default null, in_house boolean default false,
                                              query_text text default null)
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
alter function public.fold_text(text) owner to ranking_reader;
alter function public.text_tier(text, text, text[]) owner to ranking_reader;
alter function public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[],
                                   text[], text[], text[], text[], boolean, text, boolean, integer) owner to ranking_reader;
alter function public.search_scope_counts(text, integer[], text[], text[], text[], text[], boolean, text)
  owner to ranking_reader;
alter function public.search_view_city_level(double precision[], text[], text[], text[], text[], boolean, text)
  owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function
  public.search_shops(text, integer, integer, boolean, double precision, text, uuid, double precision[], text[], text[],
                      text[], text[], boolean, text, boolean, integer),
  public.search_scope_counts(text, integer[], text[], text[], text[], text[], boolean, text),
  public.search_view_city_level(double precision[], text[], text[], text[], text[], boolean, text)
  to atlas_public;
