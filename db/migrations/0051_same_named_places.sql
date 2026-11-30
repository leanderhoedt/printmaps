-- Geo-expansion ticket 03 (ADR-0012 §5, §6; D-084 §5, §6; FR-054.1–2, FR-007, FR-039): same-named places are told
-- apart, and postal codes are read by each country's rule.
--
-- * `places` gains `official_names` (language → official name, for names that are not Dutch, French or German),
--   `population` (orders suggestions, never resolves one), `source_ref` (the source's own id: a reload upserts by
--   (source_id, source_ref), so a renamed place keeps its slug and its URLs) and `region_code` (the source's code of
--   the region, "OR" for Oregon: ticket 04 fills it from GeoNames' admin1 codes). `places_official_name` counts
--   official_names too; `places_postal_codes_format` takes any country's code as stored (upper-case letters and
--   digits, hyphen-separated runs) instead of four digits, and the trigger `places_postal_codes_rule` checks each code
--   against its country's rule, `postal_fits` (owner §6: a clearly invalid format is refused): under `none` no code;
--   else the whole code fits `postal_pattern`, or, with a `postal_key`, the code is exactly its key part (NL `3011`). A
--   writer that cannot read the place's countries row is refused. Every new column is nullable or defaulted: no
--   existing row changes, and every existing code is checked here.
-- * `place_keys` reads official_names, and the keys of every place are rebuilt here. `place_names` carries the place's
--   population beside its slug, in its primary key's include, so a short prefix's most populous places still come
--   from the index alone; `place_names_sync` keeps it.
-- * `lookup_places` (0050's, dropped and created again with one more argument and more columns) returns each place's
--   region, country name and population, and orders each kind by population, most first, then slug, before the cap
--   of 20: population orders, it never resolves (several places stay suggestions).
--   - A postal code is read by the rule of every country (0049's `countries`, not four digits): an input with a digit,
--     its spaces removed and letters upper-cased (as typed, and as folded), that fits a country's `postal_pattern` is
--     compared by its `postal_key` part (NL `3011 AB` → 3011), and the key part alone is a code of that country too
--     (NL `3011`, as before). At most 20 places in all, the search's country first (`search_country`: the country of
--     the map view's centre, lib/gazetteer.ts), then by population.
--   - Text like a label, "Paris, Texas", "Portland, OR" or "Paris, United States": when the whole text names no place,
--     the name (or postal code) before the first comma, among the places whose region, region code, country code or
--     country name equals each part after it (`place_within`). Read by name and filtered in the database, so a place
--     outside the name's 20 most populous is found too.
-- * `place_regions()` reads the distinct (country, region) pairs by the new index `places_country_region`, one probe
--   per pair (a loose index scan), with the country's name: the region filter's values, scoped by country, without
--   reading every place (lib/discovery/facets.ts read `select distinct region from places`).
-- * The search functions (0048's `search_shops`, `search_scope_counts` and `search_view_city_level`, same signatures,
--   replaced) pass `<country>:<region>` to 0048's unchanged `listing_matches` as its region, and the app sends region
--   filter values the same way (`BE:Limburg`, `NL:Limburg`): a region name used in two countries filters each
--   country's shops only. Belgian filter ids in links stay as they are (lib/discovery/facets.ts, ADR-0012 §6).
-- * `country_at(lng, lat)`: the country whose coverage polygon holds a point, or none when no polygon or several hold
--   it (never a silent pick): the search's country for a map view's centre. ADR-0007 exception (§1 lets a security
--   definer function read listing tables only): atlas_public has no PostGIS (no usage on `extensions`), so this
--   geography helper runs as its own owner, `geo_reader` (NOLOGIN, no BYPASSRLS), which reads coverage_areas'
--   country and boundary and nothing else, as 0032's place_point runs as ranking_reader
--   (docs/review/ADR-0007-SECURITY-REVIEW.md, addendum of 2026-11-30). A GiST index serves it.
-- * atlas_public executes `country_at`, `place_regions()`, `place_within` and the new `lookup_places`.
--
-- Rollback, in a new migration (docs/review/evidence/geo-03-same-named-places/rollback.sql, dry-run in a rolled-back
-- transaction): the app first goes back to a build before this lane; then recreate 0050's lookup_places with its grant,
-- 0048's three search functions, 0050's place_keys and place_names_sync, place_names' primary key without population
-- and drop its column; drop place_regions, country_at (and geo_reader once no database of the cluster has 0051),
-- coverage_areas_boundary, places_country_region, the postal trigger, its function and postal_fits, place_within, the
-- source_ref constraint; and restore 0001's two checks (which fail while a place has a code that is not four digits or
-- only official_names: such places, loaded after this migration, go first). Dropping official_names, population,
-- source_ref and region_code loses data: the owner decides (spec §6); they can stay unread.

alter table public.places
  add column official_names jsonb not null default '{}',
  add column population bigint check (population >= 0),
  add column source_ref text check (source_ref <> ''),
  add column region_code text check (region_code <> ''),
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

-- Whether a place may list `code` under its country's rule: none under `none`; else the whole code fits the pattern,
-- or, with a postal_key, the code is exactly its key part (NL 3011). The one definition the trigger and the check of
-- existing rows below read.
create function public.postal_fits(code text, rule public.countries) returns boolean
language sql immutable parallel safe set search_path = '' as $$
  select rule.postal_check <> 'none'
     and coalesce(case when rule.postal_key is null then code ~ rule.postal_pattern
                       else substring(code from rule.postal_key) = code end, false)
$$;

-- Each code as its country's rule stores it (shop_place_check compares a shop's code with these). Run as the writer,
-- who reads countries and executes postal_fits (ticket 04's loader role will). A country row the writer cannot see
-- (RLS) is refused, never skipped: the foreign key, checked as the owner, would let the codes through unchecked.
create function public.check_place_postal_codes() returns trigger
language plpgsql set search_path = '' as $$
declare
  c public.countries;
  bad text;
begin
  select * into c from public.countries where code = new.country;
  if not found then
    raise exception 'Places in % need its countries row, readable by the writer.', new.country
      using errcode = 'foreign_key_violation';
  end if;
  -- A code of no country's shape is places_postal_codes_format's to refuse (constraints run after this trigger).
  select u.code into bad from unnest(new.postal_codes) as u(code)
  where u.code ~ '^[0-9A-Z]+(-[0-9A-Z]+)*$' and not public.postal_fits(u.code, c)
  limit 1;
  if bad is not null then
    raise exception 'Postal code % does not fit % (%).', bad, c.name_en, c.code
      using errcode = 'check_violation',
            hint = 'Store each code as its country''s rule reads it: the whole code, or its postal_key part.';
  end if;
  return new;
end
$$;
create trigger places_postal_codes_rule before insert or update of postal_codes, country on public.places
  for each row execute function public.check_place_postal_codes();
do $$
begin
  if exists (select from public.places p join public.countries c on c.code = p.country, unnest(p.postal_codes) u(code)
             where not public.postal_fits(u.code, c)) then
    raise exception 'A place has a postal code its country''s rule refuses: correct it before this migration.';
  end if;
end
$$;

create index places_country_region on public.places (country, region) where region is not null;

-- Whether a place lies where `quals` say: each part (folded, as place_key) is its region, its region's code, its
-- country's code or its country's name ("Paris, Texas", "Portland, OR", "Paris, United States"). The one definition
-- lookup_places' postal and name branches read.
create function public.place_within(quals text[], region text, region_code text, country text, country_name text)
returns boolean language sql immutable parallel safe set search_path = '' as $$
  select not exists (select from unnest(quals) w
                     where not coalesce(w = any (array[public.place_key(region), public.place_key(region_code),
                                                       lower(country), public.place_key(country_name)]), false))
$$;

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
create function public.lookup_places(inputs text[], prefix_inputs text[] default '{}', country_code text default null,
                                     search_country text default null)
returns table (input text, id uuid, slug text, country text, name_en text, region text, country_name text,
               population bigint, match text)
language sql stable set search_path = '' set jit = off as $$
  with country_names as (
    -- Read once, as one map: a join per row cost a tenth of a 5,000-cell import's lookup.
    select jsonb_object_agg(c.code, c.name_en) as names from public.countries c
  ),
  q as (
    -- `base`: the text before the first comma; `quals`: each part after it, folded ("Paris, Texas").
    select i.input, bool_or(i.prefix) as prefix, k.key, b.base, b.base_key, b.quals
    from (select u, false from unnest(inputs) as u union all select u, true from unnest(prefix_inputs) as u)
         as i(input, prefix)
    cross join lateral (select public.place_key(i.input) as key) k
    cross join lateral (
      select case when strpos(i.input, ',') = 0 then i.input else split_part(i.input, ',', 1) end as base,
             case when strpos(i.input, ',') = 0 then k.key else public.place_key(split_part(i.input, ',', 1)) end
               as base_key,
             case when strpos(i.input, ',') = 0 then '{}'::text[]
                  else array(select f.w from unnest(string_to_array(i.input, ',')) with ordinality as s(part, n)
                             cross join lateral (select public.place_key(s.part) as w) f
                             where s.n > 1 and f.w <> '') end as quals
    ) b
    where i.input is not null
    group by i.input, k.key, b.base, b.base_key, b.quals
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
    cross join lateral (select distinct x from unnest(array[upper(regexp_replace(q.base, '\s', '', 'g')),
                                                             upper(replace(q.base_key, ' ', ''))]) as x) as v(code)
    join rules r on v.code ~ r.postal_pattern
                 or (r.postal_key is not null and substring(v.code from r.postal_key) = v.code)
    cross join lateral unnest(r.codes) as c
    where q.base_key ~ '[0-9]'
    group by 1, 2
  ),
  -- Every place a code names, by the postal index (one key at a time), then at most 20 per input: the search's
  -- country first, then by population.
  postal_all as (
    select distinct k.input, p.id, p.slug, p.country, p.name_en, p.region, p.region_code, p.population
    from codes k cross join lateral (
      select p.id, p.slug, p.country, p.name_en, p.region, p.region_code, p.population from public.places p
      where p.postal_codes @> array[k.key] and p.country = any(k.countries)
        and (country_code is null or p.country = country_code)
      offset 0) p -- one index read per key: not flattened into a join that reads every place
  ),
  postal as (
    select r.input, r.id, r.slug, r.country, r.name_en, r.region, r.population
    from (
      select a.*, row_number() over (partition by a.input
                                     order by coalesce(a.country = search_country, false) desc,
                                              a.population desc nulls last, a.slug collate "C") as n
      from postal_all a join q on q.input = a.input cross join country_names cn
      where cardinality(q.quals) = 0
         or public.place_within(q.quals, a.region, a.region_code, a.country, cn.names ->> a.country)
    ) r
    where r.n <= 20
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
  within as (
    select q.input, m.id, m.slug, m.country, m.name_en, m.region, m.population
    from q cross join country_names cn cross join lateral (
      select p.id, p.slug, p.country, p.name_en, p.region, p.population
      from public.place_names n join public.places p on p.id = n.place_id
      where n.key = q.base_key and (country_code is null or p.country = country_code)
        and public.place_within(q.quals, p.region, p.region_code, p.country, cn.names ->> p.country)
      order by p.population desc nulls last, p.slug collate "C" limit 20) m
    where cardinality(q.quals) > 0
      and not exists (select from codes k where k.input = q.input)
      and not exists (select from names e where e.input = q.input)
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
    select *, 'name' from within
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
      and not exists (select from within e where e.input = q.input)
  )
  select f.input, f.id, f.slug, f.country, f.name_en, f.region, (select names from country_names) ->> f.country,
         f.population, f.match
  from found f
$$;
grant execute on function public.lookup_places(text[], text[], text, text),
  public.place_within(text[], text, text, text, text) to atlas_public;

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

-- 0048's search functions, with `<country>:<region>` as listing_matches' region (its body unchanged): a region filter
-- value names a region of one country. Nothing else changes.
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
      and public.listing_matches(r.id, p.country || ':' || p.region, processes, products, finishings, regions, in_house,
                                 client_types)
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
    where public.listing_matches(r.id, p.country || ':' || p.region, processes, products, finishings, regions, in_house,
                                 client_types)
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
      and public.listing_matches(r.id, p.country || ':' || p.region, processes, products, finishings, regions, in_house,
                                 client_types)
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

-- The country a point lies in, by the coverage polygons, or none when no polygon or several hold it: the search's
-- country for a map view's centre (lib/gazetteer.ts). ADR-0007 exception, see the header: its own owner, geo_reader.
do $$
begin
  if not exists (select from pg_roles where rolname = 'geo_reader') then
    create role geo_reader nologin noinherit;
  end if;
end
$$;
grant geo_reader to current_user;
grant usage on schema extensions to geo_reader; -- PostGIS's functions
create policy "geo reader reads coverage" on public.coverage_areas for select to geo_reader using (true);
grant select (country, boundary) on public.coverage_areas to geo_reader;
create index coverage_areas_boundary on public.coverage_areas using gist (boundary);
create function public.country_at(lng double precision, lat double precision) returns text
language sql stable strict security definer set search_path = '' as $$
  select case when count(*) = 1 then min(a.country) end
  from public.coverage_areas a
  where extensions.st_intersects(a.boundary,
                                 extensions.st_setsrid(extensions.st_point(lng, lat), 4326)::extensions.geography)
$$;
grant create on schema public to geo_reader;
alter function public.country_at(double precision, double precision) owner to geo_reader;
revoke create on schema public from geo_reader;
grant execute on function public.country_at(double precision, double precision) to atlas_public;
