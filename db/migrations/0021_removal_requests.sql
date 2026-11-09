-- Ticket 47 (FR-052, FR-019, FR-049; spec §8 scenario 15; docs/05 data subject rights; D-010): anyone asks for a
-- listing's removal or for their data to be handled, without an account, from the listing's report form. A request
-- names an address for its acknowledgement and decision (kept with the request only; its deletion after the last
-- notice is ticket 61's retention job), says why, and gets a due date one month after receipt, set here, never by the
-- caller. The queue puts waiting requests first, by due date (the internal target is 7 days).
--
-- An editor can hide the listing at once while deciding: hide_for_removal suppresses it through the publishing service
-- (change_listing_status, with its reason and audit event) and records that this request hid it, in one transaction;
-- a listing already hidden for another reason is left alone and not recorded. decide_report then, in the same
-- transaction as the decision, hides it when the request is approved (if it is still public) and restores it when the
-- request is rejected (only if this request hid it and it is still hidden). The requester gets the decision and its
-- reason, never an internal note. An owner's removal request (0019) becomes such a request, answered at the owner's
-- account address.
--
-- Rollback, in a new migration: drop hide_for_removal and removal_notice; recreate staff_reports and decide_report as
-- in 0018 and request_removal as in 0019; drop the trigger, its function, the checks and the three columns (after
-- deleting the removal_privacy reports); restore reports_owner_kind as in 0019; revoke the grants; then 0020's rollback.

alter table public.reports
  add column requester_email text check (char_length(requester_email) between 3 and 254),
  add column due_on date,
  add column suppressed_at timestamptz;
alter table public.reports add constraint reports_removal
  check (kind <> 'removal_privacy'
         or (field is null and requester_email is not null and due_on is not null and char_length(details) >= 10));
-- Only a removal or privacy request keeps an address (docs/05 minimisation).
alter table public.reports add constraint reports_requester check (kind = 'removal_privacy' or requester_email is null);
alter table public.reports drop constraint reports_owner_kind;
alter table public.reports add constraint reports_owner_kind
  check (owner_id is null or kind in ('correction', 'report_problem', 'removal_privacy'));

-- The due date is the database's: one month after receipt, for a removal or privacy request only.
create function public.set_report_due() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.due_on := case when new.kind = 'removal_privacy' then (now() + interval '1 month')::date end;
  return new;
end
$$;
create trigger reports_due before insert on public.reports
  for each row execute function public.set_report_due();

grant insert (requester_email) on public.reports to atlas_app, owner_editor;
grant select (due_on, suppressed_at, requester_email), update (suppressed_at) on public.reports to report_reviewer;
grant execute on function
  public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  to report_reviewer;
-- The owner's removal request is answered at the account's own address.
create policy "owner editor reads its address" on auth."user" for select to owner_editor using (true);
grant usage on schema auth to owner_editor;
grant select (id, email) on auth."user" to owner_editor;

drop function public.staff_reports(uuid, text);
create function public.staff_reports(actor uuid, session_token text)
returns table (id uuid, shop_id uuid, shop_name text, shop_slug text, kind public.report_kind,
               field public.report_field, suggested_value text, evidence_url text, details text, owner boolean,
               due_on date, suppressed_at timestamptz, status public.report_status, created_at timestamptz, decided_at timestamptz,
               decision_reason text, internal_note text, before text, after text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select r.id, r.shop_id, s.name, s.slug, r.kind, r.field, r.suggested_value, r.evidence_url::text, r.details,
           r.owner_id is not null, r.due_on, r.suppressed_at, r.status, r.created_at, r.decided_at, r.decision_reason, r.internal_note,
           v.before, v.after
    from public.reports r
    join public.shops s on s.id = r.shop_id
    left join public.shop_revisions v on v.report_id = r.id and v.field = r.field
    where r.status = 'pending'
       or r.id in (select d.id from public.reports d where d.status <> 'pending'
                   order by d.decided_at desc, d.id limit 50)
    order by r.status <> 'pending',
             case when r.status = 'pending' then r.kind <> 'removal_privacy' end,
             case when r.status = 'pending' then r.due_on end,
             case when r.status = 'pending' then r.created_at end, r.decided_at desc, r.id;
end
$$;

create or replace function public.decide_report(actor uuid, session_token text, report uuid,
                                                decision public.report_status, reason text, note text)
returns table (outcome text, shop uuid, changed boolean)
language plpgsql security definer set search_path = '' as $$
declare
  why text;
  memo text := nullif(trim(note), '');
  r record;
  s record;
  old_value text;
  new_value text;
  other public.report_field;
  other_now text;
  other_id uuid;
  other_value text;
  applied boolean := false;
begin
  perform public.check_listing_staff(actor, session_token);
  why := public.listing_reason(reason);
  if decision is null or decision not in ('approved', 'rejected') or char_length(memo) > 2000 then
    raise exception 'decision' using errcode = '22023';
  end if;
  select x.shop_id, x.kind, x.field, x.suggested_value, x.owner_id, x.created_at, x.suppressed_at into r
  from public.reports x where x.id = report and x.status = 'pending' for update;
  if not found then
    return query select 'conflict', null::uuid, false;
    return;
  end if;
  if decision = 'approved' and r.owner_id is not null and r.kind = 'correction' and not exists (
    select from public.shop_memberships m where m.shop_id = r.shop_id and m.user_id = r.owner_id
  ) then
    return query select 'stale', r.shop_id, false;
    return;
  end if;
  if decision = 'approved' and r.kind = 'correction'
     and r.field in ('name', 'website', 'postal_code', 'description', 'public_email', 'public_phone') then
    if r.field = 'name' and char_length(trim(r.suggested_value)) not between 2 and 120 then
      raise exception 'value' using errcode = '22023';
    end if;
    select x.name, x.website, x.postal_code, x.description, x.public_email, x.public_phone, x.contact_source,
           x.contact_permission_on is not null and x.contact_source is not null as permitted
    into s from public.shops x where x.id = r.shop_id for update;
    if r.field in ('public_email', 'public_phone') then
      other := case r.field when 'public_email' then 'public_phone' else 'public_email' end;
      other_now := case r.field when 'public_email' then s.public_phone else s.public_email end;
      select x.id, x.suggested_value into other_id, other_value from public.reports x
      where x.shop_id = r.shop_id and x.owner_id = r.owner_id and x.field = other and x.status = 'pending'
      for update;
      if other_id is null and other_now is not null
         and (not s.permitted or s.contact_source is distinct from 'self_report') then
        return query select 'needs_both', r.shop_id, false;
        return;
      end if;
    end if;
    old_value := case r.field when 'name' then s.name when 'website' then s.website when 'postal_code' then s.postal_code
                              when 'description' then s.description when 'public_email' then s.public_email
                              else s.public_phone end;
    begin
      if r.field = 'name' then
        update public.shops x set name = trim(r.suggested_value), updated_at = now()
        where x.id = r.shop_id returning x.name into new_value;
      elsif r.field = 'website' then
        update public.shops x set website = r.suggested_value::public.web_address, updated_at = now()
        where x.id = r.shop_id returning x.website into new_value;
      elsif r.field = 'postal_code' then
        update public.shops x set postal_code = r.suggested_value, updated_at = now()
        where x.id = r.shop_id returning x.postal_code into new_value;
      elsif r.field = 'description' then
        update public.shops x set description = r.suggested_value, updated_at = now()
        where x.id = r.shop_id returning x.description into new_value;
      else
        -- Both details, with the owner's permission from the day they sent this proposal.
        update public.shops x set
          public_email = case when r.field = 'public_email' then r.suggested_value
                              when other_id is not null then other_value else x.public_email end,
          public_phone = case when r.field = 'public_phone' then r.suggested_value
                              when other_id is not null then other_value else x.public_phone end,
          contact_permission_on = r.created_at::date, contact_source = 'self_report', updated_at = now()
        where x.id = r.shop_id
        returning case when r.field = 'public_email' then x.public_email else x.public_phone end into new_value;
        if other_id is not null then
          insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
          values (r.shop_id, other, other_now, other_value, other_id, actor);
          update public.reports x
          set status = 'approved', decided_at = now(), decided_by = actor, decision_reason = why, internal_note = memo
          where x.id = other_id;
          insert into public.audit_events (actor, action, details)
          values (actor::text, 'report.approved',
                  jsonb_build_object('report', other_id, 'shop', r.shop_id, 'kind', 'correction', 'field', other,
                                     'owner', true, 'applied', true, 'with', report, 'reason', why,
                                     'noted', memo is not null));
        end if;
      end if;
    exception when check_violation then
      raise exception 'value' using errcode = '22023';
    end;
    if r.owner_id is not null then
      update public.shops x set last_owner_update_at = current_date where x.id = r.shop_id;
    end if;
    insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
    values (r.shop_id, r.field, old_value, new_value, report, actor);
    applied := true;
  end if;
  -- Ticket 47: a removal or privacy request's listing is hidden when it is approved (hidden now if it is public), and
  -- restored when it is rejected, only if this request hid it and it is still hidden. One transaction with the decision.
  if r.kind = 'removal_privacy' then
    if decision = 'approved' then
      applied := public.change_listing_status(actor, session_token, r.shop_id, 'published', 'suppressed', why) = 'done';
    elsif r.suppressed_at is not null then
      applied := public.change_listing_status(actor, session_token, r.shop_id, 'suppressed', 'published', why) = 'done';
    end if;
  end if;
  update public.reports x
  set status = decision, decided_at = now(), decided_by = actor, decision_reason = why, internal_note = memo
  where x.id = report;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'report.' || decision::text,
          jsonb_build_object('report', report, 'shop', r.shop_id, 'kind', r.kind, 'field', r.field,
                             'owner', r.owner_id is not null, 'applied', applied, 'reason', why,
                             'noted', memo is not null));
  return query select 'done', r.shop_id, applied;
end
$$;

-- Hides a waiting removal or privacy request's listing while deciding, through the publishing service, and records that
-- this request did it. Returns 'done'; 'not_public' when the listing is not public (hidden for another reason or no
-- longer published: nothing is recorded, so rejecting the request never restores it); 'conflict' when the request is
-- no longer waiting or already hid it.
create function public.hide_for_removal(actor uuid, session_token text, report uuid, reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  listing uuid;
begin
  perform public.check_listing_staff(actor, session_token);
  select x.shop_id into listing from public.reports x
  where x.id = report and x.kind = 'removal_privacy' and x.status = 'pending' and x.suppressed_at is null
  for update;
  if not found then
    return 'conflict';
  end if;
  if public.change_listing_status(actor, session_token, listing, 'published', 'suppressed', reason) <> 'done' then
    return 'not_public';
  end if;
  update public.reports x set suppressed_at = now() where x.id = report;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'report.listing_hidden', jsonb_build_object('report', report, 'shop', listing));
  return 'done';
end
$$;

-- For a decided removal or privacy request: where its decision notice goes, the listing's name, the decision and its
-- reason. Only staff, and the address only to the Server Action that sends the notice.
create function public.removal_notice(actor uuid, session_token text, report uuid)
returns table (email text, shop_name text, status public.report_status, reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select r.requester_email, s.name, r.status, r.decision_reason
    from public.reports r join public.shops s on s.id = r.shop_id
    where r.id = report and r.kind = 'removal_privacy' and r.status <> 'pending';
end
$$;

-- 0019's owner removal request, now a removal or privacy request at the account's address.
create or replace function public.request_removal(actor uuid, session_token text, listing uuid, why text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v text := nullif(trim(why), '');
  made uuid;
begin
  perform public.check_shop_owner(actor, session_token, listing);
  if v is null or char_length(v) not between 10 and 1000 then
    raise exception 'removal' using errcode = '22023';
  end if;
  insert into public.reports (shop_id, kind, details, owner_id, requester_email)
  select listing, 'removal_privacy', v, actor, u.email from auth."user" u where u.id = actor
  returning reports.id into made;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'report.removal_requested', jsonb_build_object('report', made, 'shop', listing));
  return made;
end
$$;

grant create on schema public to report_reviewer;
alter function public.staff_reports(uuid, text) owner to report_reviewer;
alter function public.hide_for_removal(uuid, text, uuid, text) owner to report_reviewer;
alter function public.removal_notice(uuid, text, uuid) owner to report_reviewer;
revoke create on schema public from report_reviewer;
grant execute on function
  public.staff_reports(uuid, text),
  public.hide_for_removal(uuid, text, uuid, text),
  public.removal_notice(uuid, text, uuid)
  to atlas_app;
