-- Ticket 58 (FR-038, FR-034, FR-052; docs/06 "Staleness job"; docs/operations/FRESHNESS.md): the admin report and the
-- stale-records queue, for stepped-up staff only. Counts and ages only, from what the atlas records: no engagement
-- figure is computed (none is measured), no personal data is returned (no names of people, addresses or notes).
-- - staff_report: listings by status, published unclaimed listings, moderation latency per queue (decisions in the last
--   90 days: how many, the median hours from receipt to decision; what waits and the oldest wait), provenance coverage
--   (published listings with a recorded origin; capabilities of published listings with a recorded source) and the
--   removal and privacy requests against their deadlines (FR-052.2: internal target 7 days, due date one month).
-- - staff_stale_queue: the records past the thresholds FRESHNESS.md documents, oldest first.
-- Both run as atlas_reporter, a role that reads only the columns these need.
--
-- Rollback, in a new migration: drop the two functions, the policies and grants below, and the atlas_reporter role.

do $$
begin
  if not exists (select from pg_roles where rolname = 'atlas_reporter') then
    create role atlas_reporter nologin noinherit;
  end if;
end
$$;
grant atlas_reporter to current_user;

create policy "reporter reads listings" on public.shops for select to atlas_reporter using (true);
grant select (id, name, listing_status, claim_status, created_at, last_checked_at, last_owner_update_at,
              owner_confirmed_at, status_changed_at, import_batch_id, merged_into) on public.shops to atlas_reporter;
-- An editor's capability check (ticket 51) is the check a listing gets in practice: it counts as its last look.
create policy "reporter reads capability checks" on public.capability_checks for select to atlas_reporter using (true);
grant select (shop_id, checked_at, withdrawn_at) on public.capability_checks to atlas_reporter;
create policy "reporter reads capabilities" on public.shop_capabilities for select to atlas_reporter using (true);
grant select (shop_id, source_id) on public.shop_capabilities to atlas_reporter;
create policy "reporter reads claims" on public.claims for select to atlas_reporter using (true);
grant select (id, shop_id, status, created_at, decided_at) on public.claims to atlas_reporter;
create policy "reporter reads nominations" on public.submissions for select to atlas_reporter using (true);
grant select (id, shop_name, status, created_at, decided_at) on public.submissions to atlas_reporter;
create policy "reporter reads reports" on public.reports for select to atlas_reporter using (true);
grant select (id, shop_id, kind, status, created_at, decided_at, due_on) on public.reports to atlas_reporter;
create policy "reporter reads media" on public.media_assets for select to atlas_reporter using (true);
grant select (id, shop_id, status, uploaded_at, decided_at) on public.media_assets to atlas_reporter;
grant execute on function public.check_listing_staff(uuid, text) to atlas_reporter;

create function public.staff_report(actor uuid, session_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  since timestamptz := now() - interval '90 days';
begin
  perform public.check_listing_staff(actor, session_token);
  return jsonb_build_object(
    'listings', (select coalesce(jsonb_object_agg(listing_status, n), '{}') from (
      select s.listing_status, count(*) as n from public.shops s where s.merged_into is null group by 1) x),
    'unclaimed', (select count(*) from public.shops s
                  where s.listing_status = 'published' and s.claim_status = 'unclaimed'),
    'moderation', jsonb_build_object(
      'claims', (select jsonb_build_object(
          'decided', count(*) filter (where c.decided_at >= since),
          'medianHours', round((percentile_cont(0.5) within group (order by extract(epoch from c.decided_at - c.created_at) / 3600)
                                filter (where c.decided_at >= since))::numeric, 1),
          'waiting', count(*) filter (where c.status = 'pending'),
          'oldestDays', floor(extract(epoch from now() - min(c.created_at) filter (where c.status = 'pending')) / 86400))
        from public.claims c),
      'nominations', (select jsonb_build_object(
          'decided', count(*) filter (where n.decided_at >= since),
          'medianHours', round((percentile_cont(0.5) within group (order by extract(epoch from n.decided_at - n.created_at) / 3600)
                                filter (where n.decided_at >= since))::numeric, 1),
          'waiting', count(*) filter (where n.status = 'pending'),
          'oldestDays', floor(extract(epoch from now() - min(n.created_at) filter (where n.status = 'pending')) / 86400))
        from public.submissions n),
      'reports', (select jsonb_build_object(
          'decided', count(*) filter (where r.decided_at >= since),
          'medianHours', round((percentile_cont(0.5) within group (order by extract(epoch from r.decided_at - r.created_at) / 3600)
                                filter (where r.decided_at >= since))::numeric, 1),
          'waiting', count(*) filter (where r.status = 'pending'),
          'oldestDays', floor(extract(epoch from now() - min(r.created_at) filter (where r.status = 'pending')) / 86400))
        from public.reports r where r.kind <> 'removal_privacy'),
      'media', (select jsonb_build_object(
          'decided', count(*) filter (where m.decided_at >= since),
          'medianHours', round((percentile_cont(0.5) within group (order by extract(epoch from m.decided_at - m.uploaded_at) / 3600)
                                filter (where m.decided_at >= since))::numeric, 1),
          'waiting', count(*) filter (where m.status = 'pending'),
          'oldestDays', floor(extract(epoch from now() - min(m.uploaded_at) filter (where m.status = 'pending')) / 86400))
        from public.media_assets m)),
    'provenance', (select jsonb_build_object(
        'listings', count(*),
        'listingsWithOrigin', count(*) filter (where s.import_batch_id is not null or s.last_checked_at is not null
                                                 or s.last_owner_update_at is not null or s.owner_confirmed_at is not null
                                                 or exists (select from public.capability_checks k
                                                            where k.shop_id = s.id and k.withdrawn_at is null)),
        'capabilities', (select count(*) from public.shop_capabilities c join public.shops p on p.id = c.shop_id
                         where p.listing_status = 'published'),
        'capabilitiesWithSource', (select count(*) from public.shop_capabilities c join public.shops p on p.id = c.shop_id
                                   where p.listing_status = 'published' and c.source_id is not null))
      from public.shops s where s.listing_status = 'published'),
    'privacy', (select jsonb_build_object(
        'waiting', count(*) filter (where r.status = 'pending'),
        'pastTarget', count(*) filter (where r.status = 'pending' and r.created_at < now() - interval '7 days'),
        'pastDue', count(*) filter (where r.status = 'pending' and r.due_on < current_date),
        'nextDue', min(r.due_on) filter (where r.status = 'pending'),
        'decided', count(*) filter (where r.decided_at >= since),
        'decidedLate', count(*) filter (where r.decided_at >= since and r.decided_at::date > r.due_on))
      from public.reports r where r.kind = 'removal_privacy'),
    'at', now());
end
$$;

-- The records past their freshness thresholds (docs/operations/FRESHNESS.md), oldest first: kind, id, listing (if
-- any), a label (a listing's or a nominated shop's name, never a person's), since when, and the threshold in days.
create function public.staff_stale_queue(actor uuid, session_token text)
returns table (kind text, id uuid, shop_id uuid, label text, since timestamptz, threshold_days integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
  select q.kind, q.id, q.shop_id, q.label, q.since, q.threshold_days from (
    select 'listing'::text as kind, s.id, s.id as shop_id, s.name as label,
           -- Its last look: created, published or otherwise changed in status, checked (the column or a standing
           -- capability check), updated or confirmed by the owner.
           greatest(s.created_at, s.status_changed_at, s.last_checked_at, s.last_owner_update_at, s.owner_confirmed_at,
                    (select max(k.checked_at) from public.capability_checks k
                     where k.shop_id = s.id and k.withdrawn_at is null)) as since,
           365 as threshold_days
    from public.shops s where s.listing_status = 'published'
    union all
    select 'claim', c.id, c.shop_id, s.name, c.created_at, 7
    from public.claims c join public.shops s on s.id = c.shop_id where c.status = 'pending'
    union all
    select 'nomination', n.id, null::uuid, n.shop_name, n.created_at, 14
    from public.submissions n where n.status = 'pending'
    union all
    select case r.kind when 'removal_privacy' then 'removal' else 'report' end, r.id, r.shop_id, s.name, r.created_at,
           7
    from public.reports r left join public.shops s on s.id = r.shop_id where r.status = 'pending'
    union all
    select 'media', m.id, m.shop_id, s.name, m.uploaded_at, 7
    from public.media_assets m join public.shops s on s.id = m.shop_id where m.status = 'pending'
  ) q
  where q.since < now() - make_interval(days => q.threshold_days)
  order by q.since, q.kind, q.id
  limit 500;
end
$$;

-- A new owner needs CREATE on the schema when the migrator is not a superuser (Neon), as 0037 does.
grant create on schema public to atlas_reporter;
alter function public.staff_report(uuid, text) owner to atlas_reporter;
alter function public.staff_stale_queue(uuid, text) owner to atlas_reporter;
revoke create on schema public from atlas_reporter;
revoke execute on function public.staff_report(uuid, text), public.staff_stale_queue(uuid, text) from public;
grant execute on function public.staff_report(uuid, text), public.staff_stale_queue(uuid, text) to atlas_app;
