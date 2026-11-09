-- Ticket 92 (D-052, FR-052.7; owner ruling of 2026-11-09): a removal or privacy request may name one personal detail
-- instead of the whole listing: the public email address, the public phone number, personal data in the description, or
-- something else (handled by an editor through the listing tools, recorded here). Approving it erases that detail only:
-- the listing stays published (and is shown again if this request hid it while deciding). erase_detail clears the field
-- (the description: the editor's redacted text, or nothing), scrubs the value from the listing's earlier revisions and
-- from the request's own text, drops waiting proposals carrying it, and keeps a keyed hash of it (HMAC with a key only
-- the database holds; never the value) so the same value is refused if proposed again by an owner or a correction.
-- Imports (tickets 52 and 57) must check it too. The audit trail keeps the kind of detail, the actor and the time.
-- Rollback, in a new migration: recreate 0021's decide_report, 0023's removal_notice and 0018's propose_owner_edit
-- (owners, grants), restore
-- 0023's reports_removal and 0017's reports_owner_fields, drop erase_detail, is_erased, erased_details and erasure_key.

-- The request: which detail, if one.
alter table public.reports drop constraint reports_removal;
alter table public.reports add constraint reports_removal
  check (kind <> 'removal_privacy'
         or ((field is null or field in ('public_email', 'public_phone', 'description', 'other'))
             and (requester_email is not null or status <> 'pending') and due_on is not null
             and char_length(details) >= 10));

-- A visitor may name a contact field only to ask for its removal (a correction of one stays an owner's, 0017).
alter table public.reports drop constraint reports_owner_fields;
alter table public.reports add constraint reports_owner_fields
  check (owner_id is not null or field is null or field not in ('public_email', 'public_phone')
         or kind = 'removal_privacy');

-- The key, made here once, readable by no login role.
create table public.erasure_key (id integer primary key check (id = 1), key bytea not null);
alter table public.erasure_key enable row level security;
insert into public.erasure_key (id, key) values (1, extensions.gen_random_bytes(32));
-- Erased values, as keyed hashes per listing and field.
create table public.erased_details (
  shop_id uuid not null references public.shops (id) on delete cascade,
  field public.report_field not null,
  value_hash text not null check (value_hash ~ '^[0-9a-f]{64}$'),
  report_id uuid references public.reports (id) on delete set null,
  erased_at timestamptz not null default now(),
  primary key (shop_id, field, value_hash)
);
alter table public.erased_details enable row level security;
create policy "report reviewer reads the erasure key" on public.erasure_key for select to report_reviewer
  using (true);
grant select on public.erasure_key to report_reviewer;
create policy "report reviewer records erasures" on public.erased_details for all to report_reviewer
  using (true) with check (true);
grant select, insert on public.erased_details to report_reviewer;
grant update (description, public_email, public_phone) on public.shops to report_reviewer;
grant update (before, after) on public.shop_revisions to report_reviewer;
grant update (details), delete on public.reports to report_reviewer;
create policy "report reviewer scrubs revisions" on public.shop_revisions for update to report_reviewer
  using (true) with check (true);
create policy "report reviewer drops erased proposals" on public.reports for delete to report_reviewer
  using (status = 'pending' and kind = 'correction');

-- The keyed hash of a value as a field holds it: addresses in lower case, phone numbers as their digits and +.
create function public.erased_hash(detail public.report_field, value text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(
           case detail when 'public_phone' then regexp_replace(value, '[^0-9+]', '', 'g')
                       else lower(trim(value)) end,
           (select k.key from public.erasure_key k where k.id = 1)::text, 'sha256'), 'hex')
$$;

-- Whether a value was erased from this listing's field on request.
create function public.is_erased(listing uuid, detail public.report_field, value text) returns boolean
language sql stable security definer set search_path = '' as $$
  select value is not null and exists (
    select from public.erased_details e
    where e.shop_id = listing and e.field = detail and e.value_hash = public.erased_hash(detail, value))
$$;

-- Erases one detail of a listing (see the header). Returns whether the public listing changed.
create function public.erase_detail(listing uuid, detail public.report_field, report uuid, actor uuid,
                                    replacement text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  old text;
  new_value text := nullif(trim(replacement), '');
begin
  if detail not in ('public_email', 'public_phone', 'description') then
    return false; -- "something else": an editor applies it through the listing tools
  end if;
  if detail <> 'description' then
    new_value := null;
  elsif char_length(new_value) > 1000 then
    raise exception 'value' using errcode = '22023';
  end if;
  select case detail when 'public_email' then s.public_email when 'public_phone' then s.public_phone
                     else s.description end
  into old from public.shops s where s.id = listing for update;
  if old is null or old is not distinct from new_value then
    return false;
  end if;
  insert into public.erased_details (shop_id, field, value_hash, report_id)
  values (listing, detail, public.erased_hash(detail, old), report) on conflict do nothing;
  update public.shops s set
    public_email = case when detail = 'public_email' then null else s.public_email end,
    public_phone = case when detail = 'public_phone' then null else s.public_phone end,
    description = case when detail = 'description' then new_value else s.description end,
    updated_at = now()
  where s.id = listing;
  update public.shop_revisions v
  set before = case when v.before = old then '[removed on request]' else v.before end,
      after = case when v.after = old then '[removed on request]' else v.after end
  where v.shop_id = listing and v.field = detail and (v.before = old or v.after = old);
  update public.reports x set details = replace(x.details, old, '[removed]')
  where x.id = report and strpos(x.details, old) > 0;
  delete from public.reports x
  where x.shop_id = listing and x.field = detail and x.status = 'pending' and x.kind = 'correction'
    and public.erased_hash(detail, x.suggested_value) = public.erased_hash(detail, old);
  insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
  values (listing, detail, '[removed on request]', new_value, report, actor);
  return true;
end
$$;

-- 0021's decide_report, with the redaction for a description and the erasure of one detail.
drop function public.decide_report(uuid, text, uuid, public.report_status, text, text);
create function public.decide_report(actor uuid, session_token text, report uuid,
                                     decision public.report_status, reason text, note text,
                                     replacement text default null)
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
    -- Ticket 92: a value erased on request never comes back through a correction or an owner's proposal.
    if public.is_erased(r.shop_id, r.field, r.suggested_value) then
      return query select 'erased', r.shop_id, false;
      return;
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
  -- Ticket 92 (D-052): a request about one detail erases that detail only; the listing stays (restored if this request
  -- hid it while deciding).
  if r.kind = 'removal_privacy' and r.field is not null then
    if decision = 'approved' then
      applied := public.erase_detail(r.shop_id, r.field, report, actor, replacement);
    end if;
    if r.suppressed_at is not null then
      applied := public.change_listing_status(actor, session_token, r.shop_id, 'suppressed', 'published', why) = 'done'
                 or applied;
    end if;
  elsif r.kind = 'removal_privacy' then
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

-- 0018's propose_owner_edit, refusing an erased value.
create or replace function public.propose_owner_edit(actor uuid, session_token text, listing uuid, detail public.report_field,
                                          proposal text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v text := nullif(trim(proposal), '');
  earlier uuid;
  made uuid;
begin
  perform public.check_shop_owner(actor, session_token, listing);
  if detail is null or detail not in ('description', 'website', 'public_email', 'public_phone') or v is null
     or char_length(v) > 500
     or (detail = 'public_email' and (char_length(v) > 254 or v !~ '^[^@\s]+@[^@\s]+\.[^@\s.]+$'))
     or (detail = 'public_phone' and v !~ '^\+?[0-9][0-9 ()./-]{5,28}[0-9]$') then
    raise exception 'proposal' using errcode = '22023';
  end if;
  if detail = 'website' then
    begin
      perform v::public.web_address;
    exception when check_violation then
      raise exception 'proposal' using errcode = '22023';
    end;
  end if;
  -- Ticket 92: a value erased from this listing on request is refused (FR-052.7).
  if public.is_erased(listing, detail, v) then
    raise exception 'erased' using errcode = '22023';
  end if;
  select r.id into earlier from public.reports r
  where r.shop_id = listing and r.owner_id = actor and r.field = detail and r.status = 'pending';
  insert into public.reports (shop_id, kind, field, suggested_value, owner_id)
  values (listing, 'correction', detail, v, actor)
  on conflict (shop_id, field, owner_id) where status = 'pending' and owner_id is not null
  do update set suggested_value = excluded.suggested_value, created_at = now()
  returning reports.id into made;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'report.proposed', jsonb_build_object('report', made, 'shop', listing, 'field', detail,
                                                              'replaced', earlier is not null));
  return made;
end
$$;

-- 0023's removal_notice, with the detail the request named (null: the whole listing), for the notice's wording.
drop function public.removal_notice(uuid, text, uuid);
create function public.removal_notice(actor uuid, session_token text, report uuid)
returns table (email text, shop_name text, status public.report_status, reason text, detail public.report_field)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    with noticed as (
      update public.reports r set notice_at = now()
      where r.id = report and r.kind = 'removal_privacy' and r.status <> 'pending' and r.requester_email is not null
      returning r.requester_email, r.shop_id, r.status, r.decision_reason, r.field
    )
    select n.requester_email, s.name, n.status, n.decision_reason, n.field
    from noticed n join public.shops s on s.id = n.shop_id;
end
$$;

grant create on schema public to report_reviewer;
alter function public.erased_hash(public.report_field, text) owner to report_reviewer;
alter function public.is_erased(uuid, public.report_field, text) owner to report_reviewer;
alter function public.erase_detail(uuid, public.report_field, uuid, uuid, text) owner to report_reviewer;
alter function public.decide_report(uuid, text, uuid, public.report_status, text, text, text) owner to report_reviewer;
alter function public.removal_notice(uuid, text, uuid) owner to report_reviewer;
revoke create on schema public from report_reviewer;
revoke execute on function public.erased_hash(public.report_field, text),
  public.erase_detail(uuid, public.report_field, uuid, uuid, text) from public;
grant execute on function public.is_erased(uuid, public.report_field, text) to owner_editor;
grant execute on function public.decide_report(uuid, text, uuid, public.report_status, text, text, text),
  public.removal_notice(uuid, text, uuid) to atlas_app;
