-- Geo-expansion ticket 03 (ADR-0012 §5, §6; D-084 §5, §6; FR-054.1–2, FR-007, FR-039): same-named places are told
-- apart, and postal codes are read by each country's rule.
--
-- * `places` gains `official_names` (language → official name, for names that are not Dutch, French or German),
--   `population` (orders suggestions, never resolves one) and `source_ref` (the source's own id: a reload upserts by
--   (source_id, source_ref), so a renamed place keeps its slug and its URLs). `places_official_name` counts
--   official_names too; `places_postal_codes_format` takes any country's code as stored (upper-case letters and digits,
--   hyphen-separated runs: `9000`, `3011`, `K1A`, `1000-001`) instead of four digits. Every new column is nullable or
--   defaulted: no existing row changes.
-- * `place_keys` reads official_names, and the keys of every place are rebuilt here. `place_names` carries the place's
--   population beside its slug, in its primary key's include, so a short prefix's most populous places still come
--   from the index alone; `place_names_sync` keeps it.
-- * `lookup_places` (0050's, dropped and created again with more columns) returns each place's region and country
--   name (labels: "Paris, Texas, United States") and its population, and orders each kind by population, most first,
--   then slug, before the cap of 20: population orders, it never resolves (several places stay suggestions). A postal
--   code is read by the rule of every country (0049's `countries`, not four digits): an input with a digit, its spaces
--   removed and letters upper-cased (as typed, and as folded), that fits a country's `postal_pattern` is compared by
--   its `postal_key` part (NL `3011 AB` → 3011), and the key part alone is a code of that country too (NL `3011`, as
--   before). Each country's places come in its own top 20, so the caller can keep those of the search's country (the
--   searched place's, else the country of the map view's centre: lib/places.ts) without the cap cutting them.
-- * `place_regions()` reads the distinct (country, region) pairs by the new index `places_country_region`, one probe
--   per pair (a loose index scan), with the country's name: the region filter's values, scoped by country, without
--   reading every place (lib/discovery/facets.ts read `select distinct region from places`).
-- * `listing_matches` (0048's, same signature) compares a region filter value as `<country>:<region>` (`BE:Limburg`,
--   `NL:Limburg`), so a region name used in two countries filters each country's shops only. Belgian filter ids in
--   links stay as they are (lib/discovery/facets.ts).
-- * `country_at(lng, lat)`: the country whose coverage polygon holds a point (the search's country for a map view's
--   centre), as ranking_reader (which now reads coverage_areas), as 0032's place_point. atlas_public executes it and
--   `place_regions()`.
--
-- Rollback, in a new migration (docs/review/evidence/geo-03-same-named-places/rollback.sql, dry-run in a rolled-back
-- transaction): the app first goes back to a build before this lane; then recreate 0050's lookup_places with its grant,
-- 0048's listing_matches body, 0050's place_keys and place_names_sync, place_names' primary key without population and
-- drop its column, drop place_regions, country_at, places_country_region, ranking_reader's coverage policy and grant,
-- the source_ref constraint, and restore 0001's two checks (which fail while a place has a code that is not four digits
-- or only official_names: such places, loaded after this migration, go first). Dropping official_names, population and
-- source_ref loses data: the owner decides (spec §6); they can stay unread.

alter table public.places
  add column official_names jsonb not null default '{}',
  add column population bigint check (population >= 0),
  add column source_ref text check (source_ref <> ''),
  add constraint places_official_names_shape check (
    jsonb_typeof(official_names) = 'object'
    and not jsonb_path_exists(official_names,
      '$.keyvalue() ? (!(@.key like_regex "^[a-z]{2,3}$") || @.value.type() != "string" || @.value == "")')),
  add constraint places_source_ref_key unique (source_id, source_ref),
  drop constraint places_official_name,
  add constraint places_official_name check (num_nonnulls(name_nl, name_fr, name_de) > 0 or official_names <> '{}'),
  drop constraint places_postal_codes_format,
  add constraint places_postal_codes_format check (
    cardinality(postal_codes) = 0
    or array_to_string(postal_codes, ',', 'null') ~ '^[0-9A-Z]+(-[0-9A-Z]+)*(,[0-9A-Z]+(-[0-9A-Z]+)*)*$');

create index places_country_region on public.places (country, region) where region is not null;

create or replace function public.place_keys(place public.places) returns setof text
language sql immutable parallel safe set search_path = '' as $$
  select distinct k.key
  from unnest(array[place.name_en, place.name_nl, place.name_fr, place.name_de] || place.aliases
              || array(select o.value from jsonb_each_text(place.official_names) o)) as u(name)
  cross join lateral (select public.place_key(u.name) as key) k
  where k.key <> ''
$$;

alter table public.place_names add column population bigint;
alter table public.place_names drop constraint place_names_pkey,
  add constraint place_names_pkey primary key (key, place_id) include (slug, population);
grant update (population) on public.place_names to place_indexer;

-- 0050's, with the population: an unchanged key is still neither written nor locked.
create or replace function public.place_names_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with wanted as (
    select k.key, c.id as place_id, c.slug, c.population
    from changed c cross join lateral public.place_keys(c) as k(key)
  ), gone as (
    delete from public.place_names n
    where n.place_id in (select c.id from changed c)
      and not exists (select 1 from wanted w where w.place_id = n.place_id and w.key = n.key)
  ), moved as (
    update public.place_names n set slug = w.slug, population = w.population from wanted w
    where n.place_id = w.place_id and n.key = w.key
      and (n.slug <> w.slug or n.population is distinct from w.population)
  )
  insert into public.place_names (key, place_id, slug, population)
  select w.key, w.place_id, w.slug, w.population from wanted w
  where not exists (select 1 from public.place_names n where n.place_id = w.place_id and n.key = w.key);
  return null;
end
$$;

-- The keys rebuilt: official names added, populations carried (none is set yet).
insert into public.place_names (key, place_id, slug, population)
select k.key, p.id, p.slug, p.population from public.places p cross join lateral public.place_keys(p) as k(key)
where not exists (select 1 from public.place_names n where n.place_id = p.id and n.key = k.key);
update public.place_names n set population = p.population from public.places p
where p.id = n.place_id and n.population is distinct from p.population;

drop function public.lookup_places(text[], text[], text);
create function public.lookup_places(inputs text[], prefix_inputs text[] default '{}', country_code text default null)
returns table (input text, id uuid, slug text, country text, name_en text, region text, country_name text,
               population bigint, match text)
language sql stable set search_path = '' set jit = off as $$
  with q as (
    select i.input, bool_or(i.prefix) as prefix, k.key
    from (select u, false from unnest(inputs) as u union all select u, true from unnest(prefix_inputs) as u)
         as i(input, prefix)
    cross join lateral (select public.place_key(i.input) as key) k
    where i.input is not null
    group by i.input, k.key
  ),
  -- Each postal rule once (countries share them), so each pattern is matched once per input.
  rules as (
    select c.postal_pattern, c.postal_key, array_agg(c.code) as codes
    from public.countries c where c.postal_check <> 'none'
    group by c.postal_pattern, c.postal_key
  ),
  -- The codes an input is, per key: every postal code has a digit, so only such inputs are matched.
  codes as (
    select q.input, coalesce(substring(v.code from r.postal_key), v.code) as key, array_agg(distinct c) as countries
    from q
    cross join lateral (select distinct x from unnest(array[upper(regexp_replace(q.input, '\s', '', 'g')),
                                                             upper(replace(q.key, ' ', ''))]) as x) as v(code)
    join rules r on v.code ~ r.postal_pattern
                 or (r.postal_key is not null and substring(v.code from r.postal_key) = v.code)
    cross join lateral unnest(r.codes) as c
    where q.key ~ '[0-9]'
    group by 1, 2
  ),
  postal as (
    select distinct k.input, m.id, m.slug, m.country, m.name_en, m.region, m.population
    from codes k cross join lateral (
      select p.id, p.slug, p.country, p.name_en, p.region, p.population,
             row_number() over (partition by p.country order by p.population desc nulls last, p.slug collate "C") as n
      from public.places p
      where p.postal_codes @> array[k.key] and p.country = any(k.countries)
        and (country_code is null or p.country = country_code)) m
    where m.n <= 20
  ),
  names as (
    select q.input, m.id, m.slug, m.country, m.name_en, m.region, m.population
    from q cross join lateral (
      select p.id, p.slug, p.country, p.name_en, p.region, p.population
      from public.place_names n join public.places p on p.id = n.place_id
      where n.key = q.key and (country_code is null or p.country = country_code)
      order by p.population desc nulls last, p.slug collate "C" limit 20) m
    where not exists (select from codes k where k.input = q.input)
  ),
  found as (
    select q.input, p.id, p.slug, p.country, p.name_en, p.region, p.population, 'slug' as match
    from q join public.places p on p.slug = q.input
    where country_code is null or p.country = country_code
    union all
    select *, 'postal' from postal
    union all
    select *, 'name' from names
    union all
    select q.input, p.id, p.slug, p.country, p.name_en, p.region, p.population, 'prefix'
    from q cross join lateral (
      select n.place_id from public.place_names n
      where n.key >= q.key and n.key < q.key || chr(1114111)
      group by n.place_id, n.slug, n.population
      order by n.population desc nulls last, n.slug limit 20) m
    join public.places p on p.id = m.place_id
    where q.prefix and country_code is null and char_length(q.key) >= 2
      and not exists (select from codes k where k.input = q.input)
      and not exists (select from names e where e.input = q.input)
  ),
  -- Country names read once, as one map: a join per row cost a tenth of a 5,000-cell import's lookup.
  country_names as (select jsonb_object_agg(c.code, c.name_en) as names from public.countries c)
  select f.input, f.id, f.slug, f.country, f.name_en, f.region, (select names from country_names) ->> f.country,
         f.population, f.match
  from found f
$$;
grant execute on function public.lookup_places(text[], text[], text) to atlas_public;

-- The region filter's values (FR-007): each (country, region) pair once, by the index, with the country's name.
create function public.place_regions() returns table (country text, region text, country_name text)
language sql stable set search_path = '' as $$
  with recursive pairs as (
    (select p.country, p.region from public.places p where p.region is not null
     order by p.country, p.region limit 1)
    union all
    select n.country, n.region from pairs cross join lateral (
      select p.country, p.region from public.places p
      where p.region is not null and (p.country, p.region) > (pairs.country, pairs.region)
      order by p.country, p.region limit 1) n
  )
  select pairs.country, pairs.region, c.name_en from pairs join public.countries c on c.code = pairs.country
  order by pairs.region, pairs.country
$$;
grant execute on function public.place_regions() to atlas_public;

-- 0048's, with a region filter value as `<country>:<region>`: a region of that name in that country only.
create or replace function public.listing_matches(shop uuid, region text, processes text[], products text[],
                                                  finishings text[], regions text[], in_house boolean,
                                                  client_types text[])
returns boolean language sql stable set search_path = '' as $$
  select (regions is null
          or (select p.country from public.shops s join public.places p on p.id = s.place_id where s.id = shop)
             || ':' || region = any(regions))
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

-- The country a point lies in, by the coverage polygons: the search's country for a map view's centre (lib/gazetteer.ts).
-- The public role has no PostGIS (no usage on `extensions`), so, like 0032's place_point, it runs as ranking_reader,
-- which now reads the polygons (public geography).
create policy "ranking reader reads coverage" on public.coverage_areas for select to ranking_reader using (true);
grant select (country, boundary) on public.coverage_areas to ranking_reader;
create function public.country_at(lng double precision, lat double precision) returns text
language sql stable strict security definer set search_path = '' as $$
  select a.country from public.coverage_areas a
  where extensions.st_intersects(a.boundary,
                                 extensions.st_setsrid(extensions.st_point(lng, lat), 4326)::extensions.geography)
  order by a.country limit 1
$$;
grant create on schema public to ranking_reader;
alter function public.country_at(double precision, double precision) owner to ranking_reader;
revoke create on schema public from ranking_reader;
grant execute on function public.country_at(double precision, double precision) to atlas_public;
