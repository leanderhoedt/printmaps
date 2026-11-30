-- Geo-expansion ticket 08 (ADR-0012 §10, D-084 §9; FR-022, FR-034, FR-036, FR-038): editors work one country at a time.
--
-- * `staff_record_countries(actor, session_token, records)`: the country of each listing, nomination and import batch
--   among `records` (a batch: each of its listings' countries), for the admin queues' country filter. Stepped-up staff
--   only; ids and country codes, nothing else. Runs as atlas_reporter, which now also reads a listing's and a
--   nomination's place and a place's id and country.
-- * `staff_report` and `staff_stale_queue` (0041's) take `only_country`: the same figures and records for one country
--   (null: all). `staff_report` also answers `countries`, each country with records and its listings, whatever the
--   filter: the filter's options.
-- * `import_apply` (0038's, one line changed): "data obtained no later than today" no longer judges today in Brussels
--   alone; today anywhere on Earth (UTC+14) is accepted.
--
-- Rollback, in a new migration (the app first goes back to a build before this lane): drop staff_record_countries;
-- drop the new staff_report and staff_stale_queue and recreate 0041's with their owner and grants; recreate 0038's
-- import_apply; revoke atlas_reporter's new column grants and drop its places policy.

create policy "reporter reads places" on public.places for select to atlas_reporter using (true);
grant select (id, country) on public.places to atlas_reporter;
grant select (place_id) on public.shops to atlas_reporter;
grant select (place_id) on public.submissions to atlas_reporter;

create function public.staff_record_countries(actor uuid, session_token text, records uuid[])
returns table (id uuid, country text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select s.id, p.country from public.shops s join public.places p on p.id = s.place_id where s.id = any (records)
    union all
    select n.id, p.country from public.submissions n join public.places p on p.id = n.place_id
    where n.id = any (records)
    union
    select s.import_batch_id, p.country from public.shops s join public.places p on p.id = s.place_id
    where s.import_batch_id = any (records)
    order by 1, 2;
end
$$;

drop function public.staff_report(uuid, text);
create function public.staff_report(actor uuid, session_token text, only_country text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  since timestamptz := now() - interval '90 days';
begin
  perform public.check_listing_staff(actor, session_token);
  return jsonb_build_object(
    'countries', (select coalesce(jsonb_agg(jsonb_build_object('code', x.country, 'listings', x.n) order by x.country), '[]')
      from (select p.country, count(*) filter (where r.listing) as n
            from (select s.place_id, true as listing from public.shops s where s.merged_into is null
                  union all
                  select n.place_id, false from public.submissions n) r
            join public.places p on p.id = r.place_id
            group by p.country) x),
    'listings', (select coalesce(jsonb_object_agg(listing_status, n), '{}') from (
      select s.listing_status, count(*) as n from public.shops s join public.places p on p.id = s.place_id
      where s.merged_into is null and (only_country is null or p.country = only_country) group by 1) x),
    'unclaimed', (select count(*) from public.shops s join public.places p on p.id = s.place_id
                  where s.listing_status = 'published' and s.claim_status = 'unclaimed'
                    and (only_country is null or p.country = only_country)),
    'moderation', jsonb_build_object(
      'claims', (select jsonb_build_object(
          'decided', count(*) filter (where c.decided_at >= since),
          'medianHours', round((percentile_cont(0.5) within group (order by extract(epoch from c.decided_at - c.created_at) / 3600)
                                filter (where c.decided_at >= since))::numeric, 1),
          'waiting', count(*) filter (where c.status = 'pending'),
          'oldestDays', floor(extract(epoch from now() - min(c.created_at) filter (where c.status = 'pending')) / 86400))
        from public.claims c join public.shops s on s.id = c.shop_id join public.places p on p.id = s.place_id
        where only_country is null or p.country = only_country),
      'nominations', (select jsonb_build_object(
          'decided', count(*) filter (where n.decided_at >= since),
          'medianHours', round((percentile_cont(0.5) within group (order by extract(epoch from n.decided_at - n.created_at) / 3600)
                                filter (where n.decided_at >= since))::numeric, 1),
          'waiting', count(*) filter (where n.status = 'pending'),
          'oldestDays', floor(extract(epoch from now() - min(n.created_at) filter (where n.status = 'pending')) / 86400))
        from public.submissions n join public.places p on p.id = n.place_id
        where only_country is null or p.country = only_country),
      'reports', (select jsonb_build_object(
          'decided', count(*) filter (where r.decided_at >= since),
          'medianHours', round((percentile_cont(0.5) within group (order by extract(epoch from r.decided_at - r.created_at) / 3600)
                                filter (where r.decided_at >= since))::numeric, 1),
          'waiting', count(*) filter (where r.status = 'pending'),
          'oldestDays', floor(extract(epoch from now() - min(r.created_at) filter (where r.status = 'pending')) / 86400))
        from public.reports r join public.shops s on s.id = r.shop_id join public.places p on p.id = s.place_id
        where r.kind <> 'removal_privacy' and (only_country is null or p.country = only_country)),
      'media', (select jsonb_build_object(
          'decided', count(*) filter (where m.decided_at >= since),
          'medianHours', round((percentile_cont(0.5) within group (order by extract(epoch from m.decided_at - m.uploaded_at) / 3600)
                                filter (where m.decided_at >= since))::numeric, 1),
          'waiting', count(*) filter (where m.status = 'pending'),
          'oldestDays', floor(extract(epoch from now() - min(m.uploaded_at) filter (where m.status = 'pending')) / 86400))
        from public.media_assets m join public.shops s on s.id = m.shop_id join public.places p on p.id = s.place_id
        where only_country is null or p.country = only_country)),
    'provenance', (select jsonb_build_object(
        'listings', count(*),
        'listingsWithOrigin', count(*) filter (where s.import_batch_id is not null or s.last_checked_at is not null
                                                 or s.last_owner_update_at is not null or s.owner_confirmed_at is not null
                                                 or exists (select from public.capability_checks k
                                                            where k.shop_id = s.id and k.withdrawn_at is null)),
        'capabilities', (select count(*) from public.shop_capabilities c join public.shops b on b.id = c.shop_id
                         join public.places q on q.id = b.place_id
                         where b.listing_status = 'published' and (only_country is null or q.country = only_country)),
        'capabilitiesWithSource', (select count(*) from public.shop_capabilities c
                                   join public.shops b on b.id = c.shop_id join public.places q on q.id = b.place_id
                                   where b.listing_status = 'published' and c.source_id is not null
                                     and (only_country is null or q.country = only_country)))
      from public.shops s join public.places p on p.id = s.place_id
      where s.listing_status = 'published' and (only_country is null or p.country = only_country)),
    'privacy', (select jsonb_build_object(
        'waiting', count(*) filter (where r.status = 'pending'),
        'pastTarget', count(*) filter (where r.status = 'pending' and r.created_at < now() - interval '7 days'),
        'pastDue', count(*) filter (where r.status = 'pending' and r.due_on < current_date),
        'nextDue', min(r.due_on) filter (where r.status = 'pending'),
        'decided', count(*) filter (where r.decided_at >= since),
        'decidedLate', count(*) filter (where r.decided_at >= since and r.decided_at::date > r.due_on))
      from public.reports r join public.shops s on s.id = r.shop_id join public.places p on p.id = s.place_id
      where r.kind = 'removal_privacy' and (only_country is null or p.country = only_country)),
    'at', now());
end
$$;

-- 0041's stale queue, of one country when given (before its limit).
drop function public.staff_stale_queue(uuid, text);
create function public.staff_stale_queue(actor uuid, session_token text, only_country text default null)
returns table (kind text, id uuid, shop_id uuid, label text, since timestamptz, threshold_days integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
  select q.kind, q.id, q.shop_id, q.label, q.since, q.threshold_days from (
    select 'listing'::text as kind, s.id, s.id as shop_id, s.name as label, s.place_id,
           -- Its last look: created, published or otherwise changed in status, checked (the column or a standing
           -- capability check), updated or confirmed by the owner.
           greatest(s.created_at, s.status_changed_at, s.last_checked_at, s.last_owner_update_at, s.owner_confirmed_at,
                    (select max(k.checked_at) from public.capability_checks k
                     where k.shop_id = s.id and k.withdrawn_at is null)) as since,
           365 as threshold_days
    from public.shops s where s.listing_status = 'published'
    union all
    select 'claim', c.id, c.shop_id, s.name, s.place_id, c.created_at, 7
    from public.claims c join public.shops s on s.id = c.shop_id where c.status = 'pending'
    union all
    select 'nomination', n.id, null::uuid, n.shop_name, n.place_id, n.created_at, 14
    from public.submissions n where n.status = 'pending'
    union all
    select case r.kind when 'removal_privacy' then 'removal' else 'report' end, r.id, r.shop_id, s.name, s.place_id,
           r.created_at, 7
    from public.reports r join public.shops s on s.id = r.shop_id where r.status = 'pending'
    union all
    select 'media', m.id, m.shop_id, s.name, s.place_id, m.uploaded_at, 7
    from public.media_assets m join public.shops s on s.id = m.shop_id where m.status = 'pending'
  ) q
  join public.places p on p.id = q.place_id
  where q.since < now() - make_interval(days => q.threshold_days)
    and (only_country is null or p.country = only_country)
  order by q.since, q.kind, q.id
  limit 500;
end
$$;

-- 0038's import_apply with "today" anywhere on Earth; `create or replace` keeps its owner and grants.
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
  -- Today anywhere on Earth (UTC+14): not only in Belgium (0055; lib/imports/rows.ts latestToday).
  if captured > (now() at time zone 'Pacific/Kiritimati')::date then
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

-- A new owner needs CREATE on the schema when the migrator is not a superuser (Neon), as 0041 does.
grant create on schema public to atlas_reporter;
alter function public.staff_record_countries(uuid, text, uuid[]) owner to atlas_reporter;
alter function public.staff_report(uuid, text, text) owner to atlas_reporter;
alter function public.staff_stale_queue(uuid, text, text) owner to atlas_reporter;
revoke create on schema public from atlas_reporter;
revoke execute on function public.staff_record_countries(uuid, text, uuid[]), public.staff_report(uuid, text, text),
  public.staff_stale_queue(uuid, text, text) from public;
grant execute on function public.staff_record_countries(uuid, text, uuid[]), public.staff_report(uuid, text, text),
  public.staff_stale_queue(uuid, text, text) to atlas_app;
