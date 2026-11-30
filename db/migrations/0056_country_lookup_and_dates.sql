-- Geo-expansion ticket 08, review (ADR-0012 §1, §6, §10; FR-036, FR-054.2).
--
-- * `lookup_places` (0051's, one branch added): with `country_code`, an input also finds that country's places by the
--   start of their names (its first 20), where 0051 gave start-of-name matches only without a country. A nomination or
--   an import row that names its country is offered the places there, never an unrelated top 20 filtered afterwards.
-- * `import_apply` (0055's, one line changed): "data obtained no later than today" is today at UTC+3, the latest time
--   of any country in the rollout (summer time in eastern Europe), not UTC+14: the date becomes a public
--   `confirmed_at`.
--
-- `create or replace` keeps each function's owner and grants.
--
-- Rollback, in a new migration (the app first goes back to a build before this change): recreate 0051's lookup_places
-- and 0055's import_apply.

create or replace function public.lookup_places(inputs text[], prefix_inputs text[] default '{}', country_code text default null,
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
    union all
    -- A country's own first 20 by the start of a name (0056), so places elsewhere never crowd them out.
    -- ponytail: it reads every key with the prefix and joins places; if a short prefix gets slow with a large
    -- gazetteer, put the country on place_names.
    select q.input, p.id, p.slug, p.country, p.name_en, p.region, p.population, 'prefix'
    from q cross join lateral (
      select n.place_id from public.place_names n join public.places c on c.id = n.place_id
      where c.country = country_code and n.key >= q.key and n.key < q.key || chr(1114111)
      group by n.place_id, n.slug, n.population
      order by n.population desc nulls last, n.slug limit 20) m
    join public.places p on p.id = m.place_id
    where q.prefix and country_code is not null and char_length(q.key) >= 2
      and not exists (select from codes k where k.input = q.input)
      and not exists (select from names e where e.input = q.input)
      and not exists (select from within e where e.input = q.input)
  )
  select f.input, f.id, f.slug, f.country, f.name_en, f.region, (select names from country_names) ->> f.country,
         f.population, f.match
  from found f
$$;

create or replace function public.import_apply(actor uuid, session_token text, source jsonb, file_sha256 text, rows jsonb,
                                    decisions jsonb, request_key text)
returns table (batch uuid, created integer, skipped jsonb, repeated boolean, rolled_back boolean)
language plpgsql security definer set search_path = '' as $$
declare
  src uuid;
  made uuid;
  r record;
  why text;
  decision jsonb;
  seen text;
  base text;
  candidate text;
  k integer;
  shop uuid;
  done integer := 0;
  -- The rows skipped and why, gathered as arrays (appending to one jsonb value copies it each time).
  skipped_n integer[] := '{}';
  skipped_why text[] := '{}';
  passed jsonb;
  captured date;
  kept jsonb := '{}';
  earlier record;
begin
  perform public.check_listing_staff(actor, session_token);
  if coalesce(file_sha256, '') !~ '^[0-9a-f]{64}$' or coalesce(request_key, '') !~ '^[0-9a-f]{64}$'
     or jsonb_typeof(rows) <> 'array' or jsonb_typeof(decisions) <> 'object'
     or jsonb_array_length(rows) not between 1 and 5000
     or coalesce(source ->> 'type', '') not in ('manual', 'shop_website', 'self_report', 'other')
     or char_length(trim(coalesce(source ->> 'name', ''))) not between 2 and 200
     or char_length(trim(coalesce(source ->> 'licence', ''))) not between 2 and 200
     or char_length(trim(coalesce(source ->> 'acquisition', ''))) not between 3 and 500
     or char_length(trim(coalesce(source ->> 'attribution', ''))) not between 2 and 500
     or char_length(trim(coalesce(source ->> 'allowedUse', ''))) not between 10 and 2000
     or coalesce(source ->> 'captured', '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'import' using errcode = '22023';
  end if;
  captured := (source ->> 'captured')::date;
  -- Today at UTC+3, the latest time in the rollout (ADR-0012 §1): not only in Belgium, and never a day ahead of it for
  -- more than the hours between them (0056; lib/imports/rows.ts latestToday).
  if captured > ((now() at time zone 'UTC') + interval '3 hours')::date then
    raise exception 'import' using errcode = '22023';
  end if;
  -- One approval at a time: a second batch sees the first one's drafts as possible duplicates.
  perform pg_advisory_xact_lock(hashtext('public.import_apply'));
  select b.id, b.created, b.skipped, b.rolled_back_at is not null as gone into earlier
  from public.import_batches b where b.request_key = import_apply.request_key;
  if found then
    return query select earlier.id, earlier.created, earlier.skipped, true, earlier.gone;
    return;
  end if;
  insert into public.sources (source_type, name, origin_url, license, attribution, captured_at, acquisition_method,
                              allowed_use)
  values ((source ->> 'type')::public.source_type, trim(source ->> 'name'), nullif(trim(source ->> 'url'), ''),
          trim(source ->> 'licence'), trim(source ->> 'attribution'), captured, trim(source ->> 'acquisition'),
          trim(source ->> 'allowedUse'))
  returning id into src;
  insert into public.import_batches (source_id, file_sha256, created_by, request_key)
  values (src, file_sha256, actor, request_key) returning id into made;
  for r in
    select x.value as input, c.n, c.candidates, c.postal_ok, c.point_problem, c.refused, p.id as place,
           coalesce(f.matches, '[]') as matches
    from jsonb_array_elements(rows) x
    join public.import_check(actor, session_token, rows) c on c.n = (x.value ->> 'n')::integer
    left join public.import_file_matches(actor, session_token, rows) f on f.n = c.n
    left join public.places p on p.slug = x.value ->> 'place'
    order by c.n
  loop
    decision := decisions -> (r.n::text);
    seen := (select left(encode(sha256(convert_to(string_agg(v, ',' order by v collate "C"), 'UTF8')), 'hex'), 16)
             from (select e ->> 'id' as v from jsonb_array_elements(r.candidates) e
                   union all select 'row:' || (e ->> 'n') from jsonb_array_elements(r.matches) e) s);
    why := case when r.place is null or coalesce(trim(r.input ->> 'name'), '') = '' then 'place'
                when r.postal_ok is false then 'postal'
                when r.point_problem is not null then 'point'
                when jsonb_array_length(r.refused) > 0 then 'refused'
                -- D-068: it may be a listing removed at someone's request: an admin's review of that listing comes first,
                -- unless the editor says it is a different business.
                when decision ->> 'choice' is distinct from 'business'
                     and exists (select from jsonb_array_elements(r.candidates) x
                                 where public.privacy_lock((x ->> 'id')::uuid) = 'removed') then 'privacy_removed'
                when decision ->> 'choice' = 'skip' then 'duplicate'
                when seen is not null and coalesce(decision ->> 'choice', '') not in ('location', 'business')
                  then 'duplicate'
                when seen is not null and decision ->> 'seen' is distinct from seen then 'stale'
           end;
    if why is not null then
      skipped_n := skipped_n || r.n;
      skipped_why := skipped_why || why;
      continue;
    end if;
    if seen is not null then
      kept := kept || jsonb_build_object(r.n::text, decision);
    end if;
    -- The slug as a nomination's (0012): the folded name, a number on when taken, now or before (0030's triggers).
    base := coalesce(nullif(trim(both '-' from left(trim(both '-' from
              regexp_replace(public.fold_text(r.input ->> 'name'), '[^a-z0-9]+', '-', 'g')), 60)), ''), 'shop');
    candidate := base;
    k := 1;
    loop
      -- Taken now or before (0030's past slugs): try the next number without opening a subtransaction.
      -- ponytail: rows that share a name probe -2, -3 … each time (1,000 alike: about 2 s); keep a per-name counter if
      -- such files are real.
      if not exists (select from public.shops l where l.slug = candidate)
         and not exists (select from public.shop_slugs h where h.slug = candidate) then
      begin
        -- No email or phone until D-064's conditions are met (a recorded purpose and review date per batch).
        insert into public.shops (slug, name, place_id, postal_code, location, location_precision, website,
                                  description, listing_status, import_batch_id, import_row)
        values (candidate, trim(r.input ->> 'name'), r.place, nullif(r.input ->> 'postal_code', ''),
                case when r.input ->> 'lng' is not null and r.input ->> 'lat' is not null
                     then extensions.st_point((r.input ->> 'lng')::double precision,
                                              (r.input ->> 'lat')::double precision, 4326)::extensions.geography end,
                case when r.input ->> 'lng' is not null then 'exact' else 'city' end::public.location_precision,
                nullif(r.input ->> 'website', ''), nullif(r.input ->> 'description', ''), 'draft', made, r.n)
        returning id into shop;
        exit;
      exception when unique_violation then
        null; -- taken by an approval committing at the same moment
      end;
      end if;
      k := k + 1;
      candidate := base || '-' || k;
    end loop;
    insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, source_id, confirmed_at)
    select shop, t.id, (c ->> 'provision')::public.provision, 'imported', src, captured
    from jsonb_array_elements(coalesce(r.input -> 'capabilities', '[]')) c
    join public.taxonomy_terms t on t.id = c ->> 'term' and t.active;
    done := done + 1;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('n', x.n, 'reason', x.why) order by x.n), '[]') into passed
  from unnest(skipped_n, skipped_why) as x(n, why);
  update public.import_batches set created = done, skipped = passed, decisions = kept where id = made;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'import.applied',
          jsonb_build_object('batch', made, 'source', src, 'created', done, 'skipped', jsonb_array_length(passed),
                             'decided', (select count(*) from jsonb_object_keys(kept))));
  return query select made, done, passed, false, false;
end
$$;
