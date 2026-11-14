-- D-068 (owner, 2026-11-13; docs/05; FR-052): an approved privacy removal is not restorable by an ordinary restore.
-- Four kinds of hidden listing stay apart:
-- - ordinary editorial suppression (`suppressed`, an editor's reason): an editor may restore it as before (ticket 25);
-- - business closure (`archived`, ticket 31): never published again;
-- - privacy-related removal: a removal or privacy request about the whole listing (`reports.kind = removal_privacy`,
--   no field) that an editor approved. The listing stays suppressed, and no ordinary restore (or merge into it) brings
--   it back. Each approval is kept in `privacy_removals`, apart from the request (a request goes with its owner's
--   account, D-061's retention; the removal never does). Republication needs a new, documented review by an admin
--   establishing that it is permissible (its reason, which may not name an erased value, on that record); only then may
--   an editor restore it;
-- - personal-data erasure (one detail, D-052/D-059): unchanged. Its keyed hashes keep refusing the value in every field
--   and ingestion path, whatever the listing's state, so a republished listing never brings an erased value back.
-- While a request about the whole listing, or one that hid it, is open, a manual restore waits for its decision; the
-- decision's own restore (a rejected request that hid the listing) goes through (decide_report names the request it
-- decides).
-- An import row that may duplicate a privacy-removed listing is skipped ('privacy_removed') unless the editor says it is a
-- different business: the admin's review of that listing comes first. A merge into a removed listing, or into one with a
-- request waiting, is refused. A lawful new listing of the business is not banned; the lock concerns the approved
-- decision and the erased data.
-- The functions of 0027 (decide_report) and 0030 (change_listing_status, merge_listing) keep their bodies, renamed with
-- their migration's number; same-named wrappers add these checks. 0036's import_apply names itself in its body, so it
-- is replaced with that body and one more skip reason. Audit: ids, kinds, actors and
-- reasons, never a removed value.
--
-- Rollback, in a new migration: drop the three wrappers, rename the three functions back and grant them to atlas_app
-- again; restore 0036's import_apply; drop privacy_removals, privacy_lock, listing_privacy_state,
-- review_republication, check_admin and the policies and grants below. Recorded removals and reviews are lost.

-- One row per approved whole-listing removal: the lock, and its review once an admin records one.
create table public.privacy_removals (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  report_id uuid unique references public.reports (id) on delete set null,
  approved_at timestamptz not null default now(),
  approved_by uuid,
  reviewed_at timestamptz,
  reviewed_by uuid,
  review_reason text check (char_length(review_reason) between 20 and 1000),
  check ((reviewed_at is null) = (review_reason is null))
);
create index privacy_removals_open on public.privacy_removals (shop_id) where reviewed_at is null;
alter table public.privacy_removals enable row level security;
create policy "report reviewer keeps privacy removals" on public.privacy_removals for all to report_reviewer
  using (true) with check (true);
grant select, insert, update on public.privacy_removals to report_reviewer;
-- The removals approved before this migration.
insert into public.privacy_removals (shop_id, report_id, approved_at, approved_by)
select r.shop_id, r.id, coalesce(r.decided_at, now()), r.decided_by from public.reports r
where r.kind = 'removal_privacy' and r.field is null and r.status = 'approved' and r.shop_id is not null;

-- Admins only (editors may not), as staff are checked everywhere (a stepped-up session).
create function public.check_admin(actor uuid, session_token text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  if not exists (select from public.role_assignments r where r.user_id = actor and r.role = 'admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end
$$;

-- A listing's privacy lock: 'removed' (an approved whole-listing removal without a republication review),
-- 'open' (a request about the whole listing, or one that hid it while deciding, waits for a decision, other than the
-- one being decided now; a request about one detail that left the listing shown does not hold it), or null.
create function public.privacy_lock(listing uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when exists (select from public.privacy_removals p where p.shop_id = listing and p.reviewed_at is null)
      then 'removed'
    when exists (select from public.reports r
                 where r.shop_id = listing and r.kind = 'removal_privacy' and r.status = 'pending'
                   and (r.field is null or r.suppressed_at is not null)
                   and r.id::text is distinct from nullif(current_setting('app.deciding_report', true), ''))
      then 'open'
  end
$$;

-- Staff: the lock, for the listing's admin page.
create function public.listing_privacy_state(actor uuid, session_token text, listing uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return public.privacy_lock(listing);
end
$$;

-- An admin's documented review that republication is permissible: on every removal still locking the listing. Returns
-- how many it reviewed (0: nothing locks the listing; a second admin at the same moment finds none). Raises 22023
-- 'reason' for a reason out of bounds, 'names_detail' for one naming a value erased from the listing. It publishes
-- nothing: an editor restores the listing afterwards, through the ordinary action.
create function public.review_republication(actor uuid, session_token text, listing uuid, reason text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  why text := trim(coalesce(reason, ''));
  n integer;
begin
  perform public.check_admin(actor, session_token);
  if char_length(why) not between 20 and 1000 then
    raise exception 'reason' using errcode = '22023';
  end if;
  if public.is_erased(listing, why) then
    raise exception 'names_detail' using errcode = '22023';
  end if;
  perform from public.shops s where s.id = listing for update; -- one review at a time per listing
  update public.privacy_removals p
  set reviewed_at = now(), reviewed_by = actor, review_reason = why
  where p.shop_id = listing and p.reviewed_at is null;
  get diagnostics n = row_count;
  if n > 0 then
    insert into public.audit_events (actor, action, details)
    values (actor::text, 'listing.republication_reviewed',
            jsonb_build_object('shop', listing, 'removals', n, 'reason', why));
  end if;
  return n;
end
$$;

-- The status change (0030), with the lock: a restore or publication of a privacy-removed listing is refused
-- ('privacy_removed'), and waits while a request about it is open ('removal_open'). The listing's row is locked
-- first, so an approval and a restore at the same moment are taken one after the other.
alter function public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  rename to change_listing_status_0030;
revoke execute on function
  public.change_listing_status_0030(uuid, text, uuid, public.listing_status, public.listing_status, text)
  from atlas_app, report_reviewer;
create function public.change_listing_status(actor uuid, session_token text, shop uuid,
                                             seen public.listing_status, target public.listing_status,
                                             reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  lock text;
begin
  perform public.check_listing_staff(actor, session_token);
  perform from public.shops s where s.id = shop for update;
  if target = 'published' then
    lock := public.privacy_lock(shop);
    if lock is not null then
      insert into public.audit_events (actor, action, details)
      values (actor::text, 'listing.restore_refused',
              jsonb_build_object('shop', shop, 'lock', lock, 'from', seen));
      return case lock when 'removed' then 'privacy_removed' else 'removal_open' end;
    end if;
  end if;
  return public.change_listing_status_0030(actor, session_token, shop, seen, target, reason);
end
$$;

-- The merge (0030): never into a privacy-removed listing (a merged duplicate would join, and later redirect to, a
-- listing removed at someone's request), nor into one with a request waiting. A suppressed listing is never merged from (MERGEABLE), so the duplicate side
-- holds already.
alter function public.merge_listing(uuid, text, uuid, public.listing_status, text, text) rename to merge_listing_0030;
revoke execute on function public.merge_listing_0030(uuid, text, uuid, public.listing_status, text, text)
  from atlas_app;
create function public.merge_listing(actor uuid, session_token text, duplicate uuid, seen public.listing_status,
                                     canonical_slug text, reason text)
returns table (outcome text, canonical uuid)
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
  lock text;
begin
  perform public.check_listing_staff(actor, session_token);
  select s.id into target from public.shops s where s.slug = canonical_slug;
  -- Both rows, in id order, before the locks are read: an approval at the same moment is taken first or after.
  perform from public.shops s where s.id in (duplicate, target) order by s.id for update;
  lock := public.privacy_lock(target);
  if public.privacy_lock(duplicate) = 'removed' then
    return query select 'privacy_removed'::text, null::uuid;
    return;
  elsif lock = 'removed' then
    return query select 'target_removed'::text, null::uuid;
    return;
  elsif lock = 'open' then -- a request about the listing kept waits for its decision
    return query select 'target_reports'::text, null::uuid;
    return;
  end if;
  return query select * from public.merge_listing_0030(actor, session_token, duplicate, seen, canonical_slug, reason);
end
$$;

-- The report decision (0027), naming the request it decides for the transaction, so the lock lets its own restore
-- through (a rejected request that hid the listing while deciding), and keeping an approved removal apart from it.
alter function public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text, boolean)
  rename to decide_report_0027;
revoke execute on function
  public.decide_report_0027(uuid, text, uuid, public.report_status, text, text, text, text, boolean) from atlas_app;
create function public.decide_report(actor uuid, session_token text, report uuid,
                                     decision public.report_status, reason text, note text,
                                     replacement text default null, erase text default null,
                                     coarsen boolean default false)
returns table (outcome text, shop uuid, changed boolean)
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.deciding_report', coalesce(report::text, ''), true);
  return query select * from public.decide_report_0027(actor, session_token, report, decision, reason, note,
                                                       replacement, erase, coarsen);
  perform set_config('app.deciding_report', '', true);
  -- An approved whole-listing removal is kept apart from its request.
  insert into public.privacy_removals (shop_id, report_id, approved_by)
  select r.shop_id, r.id, actor from public.reports r
  where r.id = report and r.kind = 'removal_privacy' and r.field is null and r.status = 'approved'
  on conflict (report_id) do nothing;
  -- A detail erased now leaves no copy in a review's reason either (erase_detail scrubs the other stored texts).
  update public.privacy_removals p
  set review_reason = 'Reason removed: it named a detail erased later on request.'
  where p.shop_id = (select r.shop_id from public.reports r where r.id = report)
    and p.review_reason is not null and public.is_erased(p.shop_id, p.review_reason);
end
$$;

-- The import (0036's body, unchanged but for one skip reason: it names itself, so it is replaced rather than wrapped):
-- a row that may duplicate a privacy-removed listing is skipped as 'privacy_removed', unless the editor said it is a
-- different business. ponytail: import_check names at most 20 candidates per row; a removed listing ranked lower is not
-- seen here (it is then a weaker match than twenty others).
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

-- Owners and grants. Each wrapper is owned by its function's owner; the lock is read as report_reviewer.
grant create on schema public to listing_publisher, listing_curator, report_reviewer, catalogue_importer;
alter function public.check_admin(uuid, text) owner to listing_publisher;
alter function public.privacy_lock(uuid) owner to report_reviewer;
alter function public.listing_privacy_state(uuid, text, uuid) owner to report_reviewer;
alter function public.review_republication(uuid, text, uuid, text) owner to report_reviewer;
alter function public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  owner to listing_publisher;
alter function public.merge_listing(uuid, text, uuid, public.listing_status, text, text) owner to listing_curator;
alter function public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text, boolean)
  owner to report_reviewer;
revoke create on schema public from listing_publisher, listing_curator, report_reviewer, catalogue_importer;
grant execute on function public.check_listing_staff(uuid, text) to report_reviewer;
grant execute on function public.check_admin(uuid, text) to report_reviewer;
grant execute on function public.privacy_lock(uuid) to listing_publisher, listing_curator, catalogue_importer;
-- decide_report_0027 and 0021's hiding call the status change by name, as report_reviewer (0016 granted it so).
grant execute on function
  public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  to report_reviewer;
grant execute on function
  public.listing_privacy_state(uuid, text, uuid), public.review_republication(uuid, text, uuid, text),
  public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text),
  public.merge_listing(uuid, text, uuid, public.listing_status, text, text),
  public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text, boolean)
  to atlas_app;
