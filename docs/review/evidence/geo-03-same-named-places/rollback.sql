-- Rollback of migration 0051_same_named_places.sql (geo-expansion ticket 03), as a new migration would run it. Dry-run
-- in a rolled-back transaction on a scratch database (atlas_geo03, 2026-11-30). The app must first be back on a build
-- before this lane (lib/gazetteer.ts reads lookup_places' new columns and country_at; facets read place_regions).
-- 0001's two checks come back only while every place fits them: a place with a code that is not four digits, or with
-- only official_names, loaded after 0051, must go first (the check refuses otherwise, and the rollback stops).
-- official_names, population and source_ref are dropped last: that loses data, so the owner decides (spec §6); leaving
-- them in place, unread, is the alternative.
begin;
drop function public.lookup_places(text[], text[], text);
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

create or replace function public.listing_matches(shop uuid, region text, processes text[], products text[], finishings text[],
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

drop function public.place_regions();
drop function public.country_at(double precision, double precision);
drop policy "ranking reader reads coverage" on public.coverage_areas;
revoke select (country, boundary) on public.coverage_areas from ranking_reader;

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
  drop column source_ref;
rollback;
