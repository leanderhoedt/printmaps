-- Ticket 95 (FR-036, FR-022), the owner's rulings of 2026-11-12 on possible duplicates, D-063 and D-064: a CSV batch
-- checked against itself, decided row by row, approved once, and rolled back safely.
-- - Duplicates within one file (import_file_matches): a row that shares an earlier row's website host or name (legal
--   forms aside, in the same country), has a similar spelling of it in the same place (trigram similarity ≥ 0.6), or
--   lies within 150 m of it. A match is a reason to decide, never proof: chains share a website, branches a name.
--   A shared website or name is found by a window (the five nearest earlier rows); similar names compare only within
--   one place and the same first eight characters (a misspelling there is missed); points compare only within
--   neighbouring cells of about 170 m; a row lists its ten nearest matches; so 5,000 rows take about 0.2 s (evidence
--   note). ponytail: a file whose names in one place all share their first eight characters compares them all;
--   index trigrams in a table of the rows if such files are real.
-- - Decisions (import_apply): a row that may duplicate a listing or an earlier row is imported only when the editor
--   says what it is: another location of the same business, or a different business. The decision names what the
--   editor saw (the candidates and earlier rows); if the atlas or the file now shows more, the row is skipped as stale.
--   Decisions are kept with the batch. Nothing is merged; every row becomes a private draft.
-- - Approving once: the app computes a key from the check (its time), the file, the mapping, the decisions and the
--   source; a second approval with the same key (a retry, a double click) returns the first one's result, and one of a
--   batch rolled back since says so rather than import it again. Approvals run one at a time, so two
--   batches never both create one business.
-- - Contact details: an import stores no email or phone until D-064's conditions are met (lane after this one).
-- - Rollback (D-063, approved 2026-11-12 with conditions): a listing also counts as touched when a nomination points
--   at it or a detail was erased from it (its erasure must not go with it); a listing changed while the rollback runs
--   is left alone (its updated_at is compared at the write); the record keeps ids and counts, never names; a second
--   rollback returns the recorded result.
-- Rollback of this migration, in a new migration: drop import_file_matches, restore 0035's import_apply,
-- import_rollback, staff_import_batches and the importer's update policy on shops, drop the two import_batches columns, shops.import_row,
-- the index, the nominations policy and this migration's grants, and grant the contact columns back. The rewritten
-- 0035 rollback records stay as they are (ids only).

alter table public.import_batches add column request_key text check (request_key ~ '^[0-9a-f]{64}$'),
  add column decisions jsonb not null default '{}';
-- One batch per approval key, rolled back or not: the key names one check of the file (its time is part of it), so
-- an old tab sent again after a rollback is refused, and a new check makes a new key.
create unique index import_batches_request on public.import_batches (request_key) where request_key is not null;
-- Which row of the file each draft came from (provenance with the batch's decisions).
alter table public.shops add column import_row integer check (import_row between 2 and 5001);
grant insert (import_row) on public.shops to catalogue_importer;
-- A rollback locks its batch's listings while it reads them (FOR UPDATE needs the update policy to cover drafts too);
-- what it may write stays a suppression only.
drop policy "importer rolls back its listings" on public.shops;
create policy "importer rolls back its listings" on public.shops for update to catalogue_importer
  using (import_batch_id is not null) with check (import_batch_id is not null and listing_status = 'suppressed');
grant execute on function extensions.similarity(text, text) to catalogue_importer;
create policy "importer reads nominations" on public.submissions for select to catalogue_importer using (true);
grant select (shop_id, hinted_shop_id) on public.submissions to catalogue_importer;

-- `rows` as import_check takes them, staff only as it is. Per row that matches an earlier one: [{ n, reasons }], the
-- earlier rows first, at most the ten nearest (a file of one chain names a few, not thousands).
-- ponytail: a shared website or name is found by a window (the five nearest earlier rows), so a column every row
-- shares costs no more than one none share; similar names and nearby points are still joined pairwise within a place
-- and its first eight letters, or within 150 m, so thousands of rows at one point pass the 2 s limit (evidence note).
create function public.import_file_matches(actor uuid, session_token text, rows jsonb)
returns table (n integer, matches jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) > 5000 then
    raise exception 'rows' using errcode = '22023';
  end if;
  return query
  with input as materialized (
    select (r ->> 'n')::integer as n, p.id as place, p.country,
           public.business_name_key(r ->> 'name') as key, public.business_host(r ->> 'website') as host,
           case when r ->> 'lng' is not null and r ->> 'lat' is not null
                then extensions.st_point((r ->> 'lng')::double precision, (r ->> 'lat')::double precision,
                                         4326)::extensions.geography end as point,
           floor((r ->> 'lat')::double precision / 0.0015)::integer as cy,
           floor((r ->> 'lng')::double precision / 0.0025)::integer as cx
    from jsonb_array_elements(rows) r join public.places p on p.slug = r ->> 'place'
  ),
  -- Proximity by cells of 0.0015° latitude by 0.0025° longitude (about 167 m by 175 m in Belgium); a cell is narrower
  -- than 150 m above about 57° north, where a pair in cells two apart is missed.
  matched as (
    select w.n, e.earlier, w.reason
    from (select i.n, 'website_domain' as reason,
                 array_agg(i.n) over (partition by i.host, i.country order by i.n
                                      rows between 5 preceding and 1 preceding) as near
          from input i where i.host is not null
          union all
          select i.n, 'normalized_name',
                 array_agg(i.n) over (partition by i.key, i.country order by i.n
                                      rows between 5 preceding and 1 preceding)
          from input i where i.key <> '') w
    cross join unnest(w.near) e(earlier)
    union all
    select b.n, a.n, 'similar_name'
    from input a join input b on a.place = b.place and left(a.key, 8) = left(b.key, 8) and a.n < b.n
    where a.key <> b.key and extensions.similarity(a.key, b.key) >= 0.6
    union all
    select b.n, a.n, 'proximity'
    from input a
    cross join (values (-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 0), (0, 1), (1, -1), (1, 0), (1, 1)) o(dy, dx)
    join input b on b.cy = a.cy + o.dy and b.cx = a.cx + o.dx and a.country = b.country and a.n < b.n
    where a.point is not null and b.point is not null and extensions.st_dwithin(a.point, b.point, 150)
  ),
  pairs as (
    select m.n, m.earlier,
           array_agg(m.reason order by array_position(
             array['website_domain', 'normalized_name', 'similar_name', 'proximity'], m.reason)) as reasons
    from matched m group by m.n, m.earlier
  ),
  nearest as (
    select p.*, row_number() over (partition by p.n order by p.earlier desc) as k from pairs p
  )
  select p.n, jsonb_agg(jsonb_build_object('n', p.earlier, 'reasons', p.reasons) order by p.earlier)
  from nearest p where p.k <= 10 group by p.n;
end
$$;

drop function public.import_apply(uuid, text, jsonb, text, jsonb, integer[]);

-- `decisions`: { "<row>": { "choice": "location" | "business", "seen": "<what the editor saw>" } | { "choice": "skip" } },
-- where `seen` is the first 16 hex digits of the SHA-256 of the candidate listing ids and the earlier rows
-- ("row:<n>"), sorted as text and joined by commas (lib/imports/preview.ts `seenOf`). A row the editor skipped stays
-- skipped, even when nothing matches it now. `request_key`: the app's key for this approval (see the header).
create function public.import_apply(actor uuid, session_token text, source jsonb, file_sha256 text, rows jsonb,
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
  if captured > (now() at time zone 'Europe/Brussels')::date then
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

drop function public.import_rollback(uuid, text, uuid, text);

-- Rolls a batch back (see the header and 0035). Returns what happened; a batch rolled back already returns its record.
create function public.import_rollback(actor uuid, session_token text, target uuid, reason text)
returns table (deleted integer, suppressed uuid[], kept uuid[])
language plpgsql security definer set search_path = '' as $$
declare
  why text;
  gone integer;
  hidden uuid[];
  left_alone uuid[];
  done jsonb;
begin
  perform public.check_listing_staff(actor, session_token);
  why := public.listing_reason(reason); -- 3 to 500 characters, as every listing change
  -- One at a time with approvals, so no batch is created and rolled back at once.
  perform pg_advisory_xact_lock(hashtext('public.import_apply'));
  select b.rollback into done from public.import_batches b where b.id = target for update;
  if not found then
    raise exception 'batch' using errcode = 'P0002';
  end if;
  if done is not null then
    return query select (done ->> 'deleted')::integer,
                        array(select jsonb_array_elements_text(done -> 'suppressed')::uuid),
                        array(select jsonb_array_elements_text(done -> 'kept')::uuid);
    return;
  end if;
  -- The batch's listings, locked first: a claim, report, nomination or erasure being written for one of them commits
  -- before this, and the next statement (a new snapshot) sees it; one written after waits for the rollback.
  perform from public.shops s where s.import_batch_id = target for update;
  -- One statement: the deletions and suppressions see the same listings, and no temporary table is needed. Each write
  -- also compares updated_at with what this statement read, so a listing changed meanwhile is left alone.
  with touched as (
    select s.id, s.listing_status, s.updated_at,
           -- Edited since: the insert sets created_at and updated_at to one now(), and a publish or another status
           -- change (ticket 25) sets updated_at and status_changed_at to one; a later edit is after both. A rename
           -- leaves a past slug (0030).
           s.updated_at > coalesce(s.status_changed_at, s.created_at)
           or exists (select from public.shop_slugs h where h.shop_id = s.id)
           or s.claim_status <> 'unclaimed'
           or s.merged_into is not null
           or s.listing_status not in ('draft', 'published')
           or exists (select from public.shop_memberships m where m.shop_id = s.id)
           or exists (select from public.claims c where c.shop_id = s.id)
           or exists (select from public.reports p where p.shop_id = s.id)
           or exists (select from public.capability_proposals p where p.shop_id = s.id)
           or exists (select from public.shop_revisions v where v.shop_id = s.id)
           or exists (select from public.capability_checks k where k.shop_id = s.id) -- an editor's check, even withdrawn
           or exists (select from public.shops o where o.merged_into = s.id)
           or exists (select from public.submissions n where n.shop_id = s.id or n.hinted_shop_id = s.id)
           or exists (select from public.erased_details e where e.shop_id = s.id) -- the erasure stays with it
           or exists (select from public.shop_capabilities c
                      where c.shop_id = s.id and (c.evidence_level <> 'imported' or c.source_id is distinct from
                            (select b.source_id from public.import_batches b where b.id = target)))
             as kept
    from public.shops s where s.import_batch_id = target
  ),
  removed as (
    delete from public.shops s using touched t
    where s.id = t.id and not t.kept and s.listing_status = 'draft' and s.updated_at = t.updated_at
    returning s.id
  ),
  changed as (
    update public.shops s
    set listing_status = 'suppressed', status_reason = why, status_changed_at = now(), updated_at = now()
    from touched t
    where s.id = t.id and not t.kept and s.listing_status = 'published' and s.updated_at = t.updated_at
    returning s.id
  )
  select (select count(*) from removed)::integer, (select coalesce(array_agg(c.id), '{}') from changed c),
         (select coalesce(array_agg(t.id order by t.id), '{}') from touched t
          where t.id not in (select id from removed) and t.id not in (select id from changed))
  into gone, hidden, left_alone;
  update public.import_batches
  set rolled_back_at = now(), rolled_back_by = actor,
      rollback = jsonb_build_object('deleted', gone, 'suppressed', to_jsonb(hidden), 'kept', to_jsonb(left_alone))
  where id = target;
  -- Each suppression as ticket 25 records one, then the rollback with the ids it touched (never names or values).
  insert into public.audit_events (actor, action, details)
  select actor::text, 'listing.suppressed',
         jsonb_build_object('shop', s.id, 'slug', s.slug, 'from', 'published', 'to', 'suppressed', 'reason', why,
                            'batch', target)
  from public.shops s where s.id = any (hidden);
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'import.rolled_back',
          jsonb_build_object('batch', target, 'deleted', gone, 'suppressed', to_jsonb(hidden),
                             'kept', to_jsonb(left_alone), 'reason', why));
  return query select gone, hidden, left_alone;
end
$$;

drop function public.staff_import_batches(uuid, text);

-- Staff only: the batches, newest first, with their source and outcome; the listings a rollback left are named as they
-- are now (the record keeps ids only).
create function public.staff_import_batches(actor uuid, session_token text)
returns table (id uuid, source text, licence text, captured date, created integer, skipped integer, decided integer,
               created_at timestamptz, rolled_back_at timestamptz, deleted integer, suppressed integer, kept jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select b.id, s.name, s.license, s.captured_at::date, b.created, jsonb_array_length(b.skipped),
           (select count(*)::integer from jsonb_object_keys(b.decisions)), b.created_at, b.rolled_back_at,
           (b.rollback ->> 'deleted')::integer, jsonb_array_length(b.rollback -> 'suppressed'),
           (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name) order by l.name), '[]')
            from public.shops l where l.id in (select k::uuid from jsonb_array_elements_text(b.rollback -> 'kept') k))
    from public.import_batches b join public.sources s on s.id = b.source_id
    order by b.created_at desc
    limit 100;
end
$$;

-- 0035's rollback records kept `suppressed` as a count and `kept` as names; now ids only (D-063), the suppressed ones
-- from 0035's own audit record of the rollback.
update public.import_batches b
set rollback = jsonb_build_object(
      'deleted', b.rollback -> 'deleted',
      'suppressed', coalesce((select a.details -> 'suppressed' from public.audit_events a
                              where a.action = 'import.rolled_back' and a.details ->> 'batch' = b.id::text
                              order by a.at desc limit 1), '[]'),
      'kept', (select coalesce(jsonb_agg(k -> 'id' order by k ->> 'id'), '[]')
               from jsonb_array_elements(b.rollback -> 'kept') k))
where jsonb_typeof(b.rollback -> 'suppressed') = 'number';

-- D-064: imported email and phone wait for their conditions; the importer cannot write them until then.
revoke insert (public_email, public_phone, contact_source) on public.shops from catalogue_importer;

grant create on schema public to catalogue_importer;
alter function public.import_file_matches(uuid, text, jsonb) owner to catalogue_importer;
alter function public.import_apply(uuid, text, jsonb, text, jsonb, jsonb, text) owner to catalogue_importer;
alter function public.import_rollback(uuid, text, uuid, text) owner to catalogue_importer;
alter function public.staff_import_batches(uuid, text) owner to catalogue_importer;
revoke create on schema public from catalogue_importer;
grant execute on function public.import_file_matches(uuid, text, jsonb), public.import_apply(uuid, text, jsonb, text, jsonb, jsonb, text),
  public.import_rollback(uuid, text, uuid, text), public.staff_import_batches(uuid, text) to atlas_app;
