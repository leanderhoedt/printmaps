-- Ticket 48 (FR-026, FR-027; docs/05 owner reconfirmation; TEST-SEAMS S3, S4; spec §8 scenarios 5 and 6): an approved
-- owner manages their listings. They propose a new description, website, public business email or phone; every
-- proposal is a correction with its author (ticket 38's `reports`), decided by an editor in the same queue, and an
-- approved one publishes as a revision (OWNER_AUTOPUBLISH_FIELDS stays empty, FR-026). They confirm the details are
-- still current, which dates the profile's "last owner update". Nothing an owner sends changes a public page before an
-- editor approves it, except that date.
--
-- The owner's functions run as their own NOLOGIN owner, owner_editor, after check_account_session (the caller holds
-- the account's live session) and a membership of the listing; anyone else gets 42501. owns_shop answers the Proxy,
-- which gives a signed-in account that does not manage the listing a 403 before any page or action runs.
--
-- A listing shows its public email and phone only with a recorded permission and its source (D-042), one for both. An
-- approved owner contact proposal is that permission, dated when the owner sent it. Because it covers both details, it
-- applies alone only when the other detail is empty or already the owner's; otherwise the owner's proposals for both
-- apply together, and a lone one answers 'needs_both', so no detail is shown without its owner's say and none is
-- deleted. A proposal whose author no longer manages the listing (an ownership ended or was overridden) answers 'stale'
-- and can only be rejected.
--
-- Rollback, in a new migration: drop the six owner functions; recreate staff_reports as in 0016 (owned by
-- report_reviewer, executable by atlas_app) and decide_report as in 0016; delete the owner proposals, then drop the
-- reports index, constraints and owner_id; revoke report_reviewer's new columns; drop owner_editor's policies and
-- grants, then the role. Applied proposals stay on the listings (their values, a contact permission dated and sourced
-- self_report, the last owner update); the audit log keeps each.
do $$
begin
  if not exists (select from pg_roles where rolname = 'owner_editor') then
    create role owner_editor nologin noinherit;
  end if;
end
$$;
-- The migration role must be able to own, replace and drop what this role owns (Neon: no superuser).
grant owner_editor to current_user;

-- An owner's proposal: a correction with its author. Only an owner's may name the public contact fields.
alter table public.reports add column owner_id uuid references auth."user" (id) on delete cascade;
alter table public.reports add constraint reports_owner_kind check (owner_id is null or kind = 'correction');
alter table public.reports add constraint reports_owner_fields
  check (owner_id is not null or field is null or field not in ('public_email', 'public_phone'));
-- One waiting proposal per owner, listing and field: a newer one replaces it.
create unique index reports_owner_pending on public.reports (shop_id, field, owner_id)
  where status = 'pending' and owner_id is not null;

-- owner_editor: an account's memberships and claims, its listings' editable fields, and its pending proposals.
grant execute on function public.check_account_session(uuid, text) to owner_editor;
create policy "owner editor reads memberships" on public.shop_memberships for select to owner_editor using (true);
grant select (shop_id, user_id) on public.shop_memberships to owner_editor;
create policy "owner editor reads claims" on public.claims for select to owner_editor using (true);
grant select (id, shop_id, user_id, status, created_at, ended_at) on public.claims to owner_editor;
create policy "owner editor reads listings" on public.shops for select to owner_editor using (true);
create policy "owner editor confirms listings" on public.shops for update to owner_editor
  using (true) with check (true);
grant select (id, slug, name, listing_status, last_owner_update_at, description, website, public_email, public_phone,
              contact_permission_on, contact_source),
      update (last_owner_update_at)
  on public.shops to owner_editor;
create policy "owner editor files proposals" on public.reports for insert to owner_editor
  with check (status = 'pending' and owner_id is not null);
create policy "owner editor reads proposals" on public.reports for select to owner_editor
  using (owner_id is not null);
create policy "owner editor replaces proposals" on public.reports for update to owner_editor
  using (status = 'pending' and owner_id is not null) with check (status = 'pending' and owner_id is not null);
grant select (id, shop_id, field, suggested_value, status, owner_id, created_at),
      insert (shop_id, kind, field, suggested_value, owner_id),
      update (suggested_value, created_at)
  on public.reports to owner_editor;
create policy "owner editor audits" on public.audit_events for insert to owner_editor with check (true);
grant insert (actor, action, details) on public.audit_events to owner_editor;

-- report_reviewer applies the contact fields, dates an owner's update and checks the owner still manages the listing.
grant select (public_email, public_phone, contact_permission_on, contact_source, last_owner_update_at),
      update (public_email, public_phone, contact_permission_on, contact_source, last_owner_update_at)
  on public.shops to report_reviewer;
grant select (owner_id) on public.reports to report_reviewer;
-- An owner's proposal applies only while its author manages the listing.
create policy "report reviewer reads memberships" on public.shop_memberships for select to report_reviewer
  using (true);
grant select (shop_id, user_id) on public.shop_memberships to report_reviewer;

-- Fails with 42501 unless the caller holds the account's live session and manages the listing.
create function public.check_shop_owner(actor uuid, session_token text, listing uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_account_session(actor, session_token);
  if not exists (select from public.shop_memberships m where m.user_id = actor and m.shop_id = listing) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end
$$;

-- For the Proxy: whether this session's account manages the listing (42501 for no live session).
create function public.owns_shop(actor uuid, session_token text, listing uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_account_session(actor, session_token);
  return exists (select from public.shop_memberships m where m.user_id = actor and m.shop_id = listing);
end
$$;

-- The account's listings, with what an owner may propose: the contact details only as the profile shows them (a
-- detail stored without permission is never returned), which stored details are not the owner's own (then a contact
-- proposal needs both), and each field's waiting proposal from this account (never another's, such as an earlier
-- owner's).
create function public.owner_shops(actor uuid, session_token text)
returns table (id uuid, slug text, name text, listing_status public.listing_status, last_owner_update_at date,
               description text, website text, public_email text, public_phone text, contact_held text[],
               pending jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_account_session(actor, session_token);
  return query
    select s.id, s.slug, s.name, s.listing_status, s.last_owner_update_at, s.description, s.website,
           case when s.contact_permission_on is not null and s.contact_source is not null then s.public_email end,
           case when s.contact_permission_on is not null and s.contact_source is not null then s.public_phone end,
           array_remove(array[
             case when s.public_email is not null and (s.contact_permission_on is null
                       or s.contact_source is distinct from 'self_report') then 'public_email' end,
             case when s.public_phone is not null and (s.contact_permission_on is null
                       or s.contact_source is distinct from 'self_report') then 'public_phone' end
           ], null),
           coalesce((select jsonb_object_agg(r.field, r.suggested_value) from public.reports r
                     where r.shop_id = s.id and r.owner_id = actor and r.status = 'pending'), '{}'::jsonb)
    from public.shops s
    join public.shop_memberships m on m.shop_id = s.id and m.user_id = actor
    order by s.name, s.id;
end
$$;

-- The account's claims, newest first, with the listing's name.
create function public.owner_claims(actor uuid, session_token text)
returns table (id uuid, shop_name text, status public.claim_request_status, created_at timestamptz,
               ended_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_account_session(actor, session_token);
  return query
    select c.id, s.name, c.status, c.created_at, c.ended_at
    from public.claims c join public.shops s on s.id = c.shop_id
    where c.user_id = actor
    order by c.created_at desc, c.id;
end
$$;

-- Proposes a new value for one field. A waiting proposal for the same field is replaced, so an editor sees the
-- latest. Returns the proposal's id; 22023 for a field an owner cannot propose or a value it cannot take.
create function public.propose_owner_edit(actor uuid, session_token text, listing uuid, detail public.report_field,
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

-- The owner confirms the listing's details are current: the profile's "last owner update" becomes today.
create function public.confirm_owner_details(actor uuid, session_token text, listing uuid) returns date
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_shop_owner(actor, session_token, listing);
  update public.shops s set last_owner_update_at = current_date where s.id = listing;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'listing.owner_confirmed', jsonb_build_object('shop', listing));
  return current_date;
end
$$;

-- The queue (0016) says which reports are an owner's proposal.
drop function public.staff_reports(uuid, text);
create function public.staff_reports(actor uuid, session_token text)
returns table (id uuid, shop_id uuid, shop_name text, shop_slug text, kind public.report_kind,
               field public.report_field, suggested_value text, evidence_url text, details text, owner boolean,
               status public.report_status, created_at timestamptz, decided_at timestamptz,
               decision_reason text, internal_note text, before text, after text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select r.id, r.shop_id, s.name, s.slug, r.kind, r.field, r.suggested_value, r.evidence_url::text, r.details,
           r.owner_id is not null, r.status, r.created_at, r.decided_at, r.decision_reason, r.internal_note,
           v.before, v.after
    from public.reports r
    join public.shops s on s.id = r.shop_id
    left join public.shop_revisions v on v.report_id = r.id and v.field = r.field
    where r.status = 'pending'
       or r.id in (select d.id from public.reports d where d.status <> 'pending'
                   order by d.decided_at desc, d.id limit 50)
    order by r.status <> 'pending', case when r.status = 'pending' then r.created_at end, r.decided_at desc, r.id;
end
$$;

-- As 0016, and: an owner's proposal applies only while its author manages the listing ('stale' otherwise); a contact
-- proposal applies with the owner's permission, alone or with the owner's proposal for the other detail ('needs_both'
-- when that one is needed and missing, see above); an owner's approved proposal dates the last owner update.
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
  select x.shop_id, x.kind, x.field, x.suggested_value, x.owner_id, x.created_at into r
  from public.reports x where x.id = report and x.status = 'pending' for update;
  if not found then
    return query select 'conflict', null::uuid, false;
    return;
  end if;
  if decision = 'approved' and r.owner_id is not null and not exists (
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

grant create on schema public to owner_editor, report_reviewer;
alter function public.check_shop_owner(uuid, text, uuid) owner to owner_editor;
alter function public.owns_shop(uuid, text, uuid) owner to owner_editor;
alter function public.owner_shops(uuid, text) owner to owner_editor;
alter function public.owner_claims(uuid, text) owner to owner_editor;
alter function public.propose_owner_edit(uuid, text, uuid, public.report_field, text) owner to owner_editor;
alter function public.confirm_owner_details(uuid, text, uuid) owner to owner_editor;
alter function public.staff_reports(uuid, text) owner to report_reviewer;
revoke create on schema public from owner_editor, report_reviewer;
revoke execute on function public.check_shop_owner(uuid, text, uuid) from public;
grant execute on function
  public.owns_shop(uuid, text, uuid),
  public.owner_shops(uuid, text),
  public.owner_claims(uuid, text),
  public.propose_owner_edit(uuid, text, uuid, public.report_field, text),
  public.confirm_owner_details(uuid, text, uuid),
  public.staff_reports(uuid, text)
  to atlas_app;
