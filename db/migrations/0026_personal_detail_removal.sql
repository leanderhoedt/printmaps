-- Ticket 92 (D-052, FR-052.7; owner ruling of 2026-11-09): a removal or privacy request may name one personal detail
-- instead of the whole listing: the public email address, the public phone number, personal data in the description, or
-- other personal data. Approving it erases that detail only; the listing stays published (and is shown again if this
-- request hid it while deciding).
-- - The email address or the phone number: the field is cleared.
-- - The description: the editor publishes a redacted text and names the personal data that leaves it (a name, a
--   number, up to 10), each in the old text and none in the new one.
-- - Other personal data: the editor changes the listing with its own tools (for a home address, the location precision)
--   and the reason, which the requester receives, says what changed. Nothing is erased or blocked here.
-- erase_detail keeps a keyed hash of each erased value (HMAC-SHA256 with a key that only report_reviewer's functions
-- read; never the value), scrubs the value from the listing's revisions, from its requests and proposals (text, proposed
-- value, reasons, notes) and from the reasons in its audit events, and rejects waiting proposals that carry it, with the
-- editor's reason. A decision whose reason or note names the value is refused, so it is never stored again. From then on
-- the value is refused when an owner proposes it or an editor approves a correction with it; imports (tickets 52 and 57)
-- call is_erased too. Values compare as words (erased_words): lower case, punctuation as spaces, a number's digits
-- together, so "+32 9 123 45 67" and "+3291234567" are one number; a proposal is refused when any run of its words is an
-- erased value. The audit trail keeps the kind of detail, the actor and the time. The export (0025) lists the listings an
-- address was erased from; the hashes live as long as their listing (docs/operations/RETENTION.md).
-- Rollback, in a new migration: recreate 0021's decide_report and staff_reports, 0023's removal_notice, 0018's
-- propose_owner_edit and 0025's personal_data_export (owners, grants); delete or rewrite the visitor requests that name
-- a detail, then restore 0023's reports_removal and 0018's reports_owner_fields; drop erase_detail, is_erased,
-- erased_pattern, erased_hash, erased_words, erased_details and erasure_key.

-- The request: which detail, if one.
alter table public.reports drop constraint reports_removal;
alter table public.reports add constraint reports_removal
  check (kind <> 'removal_privacy'
         or ((field is null or field in ('public_email', 'public_phone', 'description', 'other'))
             and (requester_email is not null or status <> 'pending') and due_on is not null
             and char_length(details) >= 10));

-- A visitor may name a contact field only to ask for its removal (a correction of one stays an owner's, 0018).
alter table public.reports drop constraint reports_owner_fields;
alter table public.reports add constraint reports_owner_fields
  check (owner_id is not null or field is null or field not in ('public_email', 'public_phone')
         or kind = 'removal_privacy');

-- The key, made here once; only report_reviewer (no login) reads it, through the functions below.
create table public.erasure_key (id integer primary key check (id = 1), key bytea not null);
alter table public.erasure_key enable row level security;
insert into public.erasure_key (id, key) values (1, extensions.gen_random_bytes(32));
-- Erased values, as keyed hashes of their words, per listing and field.
create table public.erased_details (
  shop_id uuid not null references public.shops (id) on delete cascade,
  field public.report_field not null,
  value_hash text not null check (value_hash ~ '^[0-9a-f]{64}$'),
  words smallint not null check (words between 1 and 100),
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
grant update (before, after) on public.shop_revisions to report_reviewer;
grant update (details, suggested_value) on public.reports to report_reviewer;
create policy "report reviewer scrubs audit reasons" on public.audit_events for update to report_reviewer
  using (true) with check (true);
create policy "report reviewer reads audit reasons" on public.audit_events for select to report_reviewer
  using (true);
grant select (details), update (details) on public.audit_events to report_reviewer;

-- A value as words: lower case, every run of punctuation or space one space, a number's digits together.
create function public.erased_words(value text) returns text
language sql immutable set search_path = '' as $$
  select trim(regexp_replace(regexp_replace(lower(value), '[^[:alnum:]]+', ' ', 'g'), '([0-9]) (?=[0-9])', '\1', 'g'))
$$;

-- The keyed hash of a value's words.
create function public.erased_hash(value text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(convert_to(public.erased_words(value), 'UTF8'),
                                (select k.key from public.erasure_key k where k.id = 1), 'sha256'), 'hex')
$$;

-- A case-blind pattern that finds a value in free text however it is spaced or punctuated, whole words only.
create function public.erased_pattern(value text) returns text
language sql immutable set search_path = '' as $$
  select '\m' || replace(regexp_replace(public.erased_words(value), '([0-9])(?=[0-9])', '\1[^[:alnum:]]*', 'g'),
                         ' ', '[^[:alnum:]]+') || '\M'
$$;

-- Whether a value holds, as any run of its words, a value erased from this listing's field on request.
create function public.is_erased(listing uuid, detail public.report_field, value text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.erased_details e,
         lateral (select string_to_array(public.erased_words(value), ' ') as w) x,
         lateral generate_series(1, cardinality(x.w) - e.words + 1) i
    where e.shop_id = listing and e.field = detail
      and e.value_hash = public.erased_hash(array_to_string(x.w[i:i + e.words - 1], ' ')))
$$;

-- Erases one detail of a listing (see the header). Returns whether the public listing changed. Raises 22023 with
-- 'empty' when the listing no longer shows the detail, 'names_detail' when the editor's reason or note names the value,
-- and 'value' for a redaction that does not hold (the description).
create function public.erase_detail(listing uuid, detail public.report_field, report uuid, actor uuid,
                                    replacement text, erase text, why text, memo text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  old text;
  new_value text := nullif(trim(replacement), '');
  erased text[];
  value text;
  pattern text;
begin
  if detail not in ('public_email', 'public_phone', 'description') then
    return false; -- other personal data: the editor changes the listing with its own tools (see the header)
  end if;
  select case detail when 'public_email' then s.public_email when 'public_phone' then s.public_phone
                     else s.description end
  into old from public.shops s where s.id = listing for update;
  if old is null then
    raise exception 'empty' using errcode = '22023';
  end if;
  if detail = 'description' then
    -- The personal data the editor names, one per line: each in the old text, none in the new one.
    select coalesce(array_agg(distinct trim(l)), '{}') into erased
    from regexp_split_to_table(coalesce(erase, ''), '\n') l where public.erased_words(l) <> '';
    if cardinality(erased) not between 1 and 10 or char_length(new_value) > 1000 or exists (
      select from unnest(erased) e
      where char_length(e) > 200
         or strpos(' ' || public.erased_words(old) || ' ', ' ' || public.erased_words(e) || ' ') = 0
         or strpos(' ' || public.erased_words(coalesce(new_value, '')) || ' ', ' ' || public.erased_words(e) || ' ') > 0
    ) then
      raise exception 'value' using errcode = '22023';
    end if;
  else
    erased := array[old];
    new_value := null;
  end if;
  if exists (select from unnest(erased) e
             where concat_ws(' ', why, memo) ~* public.erased_pattern(e)) then
    raise exception 'names_detail' using errcode = '22023';
  end if;
  insert into public.erased_details (shop_id, field, value_hash, words, report_id)
  select listing, detail, public.erased_hash(e), cardinality(string_to_array(public.erased_words(e), ' ')), report
  from unnest(erased) e
  on conflict do nothing;
  update public.shops s set
    public_email = case when detail = 'public_email' then null else s.public_email end,
    public_phone = case when detail = 'public_phone' then null else s.public_phone end,
    description = case when detail = 'description' then new_value else s.description end,
    updated_at = now()
  where s.id = listing;
  -- Waiting proposals and corrections that carry the value are rejected with the editor's reason.
  with dropped as (
    update public.reports x
    set status = 'rejected', decided_at = now(), decided_by = actor, decision_reason = why
    where x.shop_id = listing and x.kind = 'correction' and x.status = 'pending' and x.field = detail
      and public.is_erased(listing, detail, x.suggested_value)
    returning x.id, x.owner_id
  )
  insert into public.audit_events (actor, action, details)
  select actor::text, 'report.rejected',
         jsonb_build_object('report', d.id, 'shop', listing, 'kind', 'correction', 'field', detail,
                            'owner', d.owner_id is not null, 'applied', false, 'erased', true, 'with', report)
  from dropped d;
  -- The value leaves every copy the app keeps of this listing's history.
  foreach value in array erased loop
    pattern := public.erased_pattern(value);
    update public.shop_revisions v
    set before = regexp_replace(v.before, pattern, '[removed]', 'gi'),
        after = regexp_replace(v.after, pattern, '[removed]', 'gi')
    where v.shop_id = listing and (v.before ~* pattern or v.after ~* pattern);
    update public.reports x
    set details = left(regexp_replace(x.details, pattern, '[removed]', 'gi'), 1000),
        suggested_value = left(regexp_replace(x.suggested_value, pattern, '[removed]', 'gi'), 500),
        decision_reason = regexp_replace(x.decision_reason, pattern, '[removed]', 'gi'),
        internal_note = left(regexp_replace(x.internal_note, pattern, '[removed]', 'gi'), 2000)
    where x.shop_id = listing
      and (x.details ~* pattern or x.suggested_value ~* pattern or x.decision_reason ~* pattern
           or x.internal_note ~* pattern);
    update public.audit_events a
    set details = jsonb_set(a.details, '{reason}', to_jsonb(regexp_replace(a.details ->> 'reason', pattern, '[removed]', 'gi')))
    where a.details ->> 'shop' = listing::text and a.details ->> 'reason' ~* pattern;
  end loop;
  insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
  values (listing, detail, '[removed on request]', new_value, report, actor);
  return true;
end
$$;

-- 0021's decide_report, with the erasure of one detail (the description: the editor's redaction and what it removes).
drop function public.decide_report(uuid, text, uuid, public.report_status, text, text);
create function public.decide_report(actor uuid, session_token text, report uuid,
                                     decision public.report_status, reason text, note text,
                                     replacement text default null, erase text default null)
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
      applied := public.erase_detail(r.shop_id, r.field, report, actor, replacement, erase, why, memo);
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

-- 0021's staff_reports, with the listing's current value of the detail a waiting removal request names (for the editor).
drop function public.staff_reports(uuid, text);
create function public.staff_reports(actor uuid, session_token text)
returns table (id uuid, shop_id uuid, shop_name text, shop_slug text, kind public.report_kind,
               field public.report_field, suggested_value text, evidence_url text, details text, owner boolean,
               due_on date, suppressed_at timestamptz, status public.report_status, created_at timestamptz, decided_at timestamptz,
               decision_reason text, internal_note text, before text, after text, listing_value text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select r.id, r.shop_id, s.name, s.slug, r.kind, r.field, r.suggested_value, r.evidence_url::text, r.details,
           r.owner_id is not null, r.due_on, r.suppressed_at, r.status, r.created_at, r.decided_at, r.decision_reason, r.internal_note,
           v.before, v.after,
           case when r.kind = 'removal_privacy' and r.status = 'pending' then
             case r.field when 'public_email' then s.public_email when 'public_phone' then s.public_phone
                          when 'description' then s.description end
           end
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

-- 0025's personal_data_export, with the listings the address was erased from.
create policy "data exporter reads erasures" on public.erased_details for select to data_exporter using (true);
grant select (shop_id, field, value_hash, erased_at) on public.erased_details to data_exporter;
create or replace function public.personal_data_export(actor uuid, session_token text, address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := lower(trim(address));
  account uuid;
  export jsonb;
begin
  perform public.check_listing_staff(actor, session_token);
  if not exists (select from public.role_assignments r where r.user_id = actor and r.role = 'admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if wanted is null or char_length(wanted) > 254 or wanted !~ '^[^@\s]+@[^@\s]+\.[^@\s.]+$' then
    raise exception 'address' using errcode = '22023';
  end if;
  select u.id into account from auth."user" u where lower(u.email) = wanted;

  export := jsonb_build_object(
    'exported_at', now(),
    'email_address', wanted,
    'account', (
      select jsonb_build_object('name', u.name, 'email', u.email, 'image', u.image, 'email_verified', u."emailVerified",
                                'created_at', u."createdAt", 'updated_at', u."updatedAt")
      from auth."user" u where u.id = account),
    'sign_in_methods', coalesce((
      select jsonb_agg(jsonb_build_object('method', a."providerId", 'added_at', a."createdAt") order by a."createdAt")
      from auth.account a where a."userId" = account), '[]'),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object('started_at', s."createdAt", 'expires_at', s."expiresAt",
                                          'ip_address', s."ipAddress", 'browser', s."userAgent")
                       order by s."createdAt")
      from auth.session s where s."userId" = account), '[]'),
    'activity', (
      select jsonb_build_object('last_active_at', a.active_at, 'inactivity_notice_sent_at', a.notice_sent_at)
      from public.account_activity a where a.user_id = account),
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object('role', r.role, 'granted_at', r.granted_at) order by r.granted_at)
      from public.role_assignments r where r.user_id = account), '[]'),
    -- Sign-in links still waiting for this address: when made and until when (never the link itself).
    'pending_sign_in_links', coalesce((
      select jsonb_agg(jsonb_build_object('sent_at', v."createdAt", 'expires_at', v."expiresAt") order by v."createdAt")
      from auth.verification v where strpos(lower(v.value), wanted) > 0), '[]'),
    'second_factor', (
      select jsonb_build_object('added_at', f.created_at, 'registered_at', f.registered_at)
      from public.staff_factors f where f.user_id = account),
    'second_factor_checks', coalesce((
      select jsonb_agg(u.verified_at order by u.verified_at) from public.staff_step_ups u where u.user_id = account), '[]'),
    'setup_codes', coalesce((
      select jsonb_agg(jsonb_build_object('issued_at', c.created_at, 'expires_at', c.expires_at) order by c.created_at)
      from public.staff_enrolment_codes c where c.user_id = account), '[]'),
    'listings_managed', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'slug', s.slug, 'since', m.granted_at)
                       order by m.granted_at)
      from public.shop_memberships m join public.shops s on s.id = m.shop_id where m.user_id = account), '[]'),
    'claims', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'role', c.role, 'status', c.status,
                                          'evidence_domain_email', c.domain_email, 'evidence_callback', c.callback,
                                          'evidence_other', c.other_evidence, 'notes', c.notes,
                                          'updates_consented_at', c.updates_consented_at,
                                          'news_consented_at', c.news_consented_at, 'requested_at', c.created_at,
                                          'decided_at', c.decided_at, 'decision_reason', c.decision_reason,
                                          'ended_at', c.ended_at)
                       order by c.created_at)
      from public.claims c join public.shops s on s.id = c.shop_id where c.user_id = account), '[]'),
    'owner_requests', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'kind', r.kind, 'field', r.field,
                                          'proposed_value', r.suggested_value, 'details', r.details,
                                          'status', r.status, 'due_on', r.due_on, 'sent_at', r.created_at,
                                          'decided_at', r.decided_at, 'decision_reason', r.decision_reason,
                                          'notice_sent_at', r.notice_at)
                       order by r.created_at)
      from public.reports r join public.shops s on s.id = r.shop_id where r.owner_id = account), '[]'),
    'removal_and_privacy_requests', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'detail', r.field, 'details', r.details,
                                          'evidence', r.evidence_url, 'status', r.status, 'due_on', r.due_on,
                                          'sent_at', r.created_at, 'decided_at', r.decided_at,
                                          'decision_reason', r.decision_reason, 'notice_sent_at', r.notice_at)
                       order by r.created_at)
      from public.reports r join public.shops s on s.id = r.shop_id
      where lower(r.requester_email) = wanted and r.owner_id is distinct from account), '[]'),
    -- A listing that shows this address as its public email (a sole trader's address is personal data, docs/05).
    'listings_showing_this_address', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'slug', s.slug, 'field', 'public_email') order by s.name)
      from public.shops s where lower(s.public_email) = wanted), '[]'),
    -- Ticket 92: listings this address was erased from on request (a keyed hash of it is kept to stop it returning).
    'erased_on_request', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'field', e.field, 'erased_at', e.erased_at)
                       order by e.erased_at)
      from public.erased_details e join public.shops s on s.id = e.shop_id
      where e.value_hash = public.erased_hash(wanted)), '[]'),
    'nomination_update_addresses', coalesce((
      select jsonb_agg(jsonb_build_object('suggested_shop', n.shop_name, 'website', n.website,
                                          'how_to_identify_it', n.identification, 'context', n.context,
                                          'purpose', c.purpose, 'given_at', c.given_at, 'status', n.status,
                                          'suggested_at', n.created_at, 'decided_at', n.decided_at,
                                          'decision_reason', n.decision_reason, 'listed_notice_at', n.live_notice_at)
                       order by c.given_at)
      from public.consents c join public.submissions n on n.id = c.submission_id
      where lower(c.email) = wanted), '[]'),
    'audit_trail', coalesce((
      select jsonb_agg(jsonb_build_object('action', e.action, 'at', e.at) order by e.at)
      from public.audit_events e
      where e.actor = account::text or e.subject_user = account or strpos(e.details::text, account::text) > 0), '[]'));

  insert into public.audit_events (actor, action, subject_user, details)
  values (actor::text, 'privacy.exported', account, jsonb_build_object('account_found', account is not null));
  return export;
end
$$;

grant create on schema public to report_reviewer;
alter function public.erased_words(text) owner to report_reviewer;
alter function public.erased_hash(text) owner to report_reviewer;
alter function public.erased_pattern(text) owner to report_reviewer;
alter function public.is_erased(uuid, public.report_field, text) owner to report_reviewer;
alter function public.erase_detail(uuid, public.report_field, uuid, uuid, text, text, text, text) owner to report_reviewer;
alter function public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text)
  owner to report_reviewer;
alter function public.removal_notice(uuid, text, uuid) owner to report_reviewer;
alter function public.staff_reports(uuid, text) owner to report_reviewer;
revoke create on schema public from report_reviewer;
grant execute on function public.is_erased(uuid, public.report_field, text) to owner_editor;
grant execute on function public.erased_hash(text) to data_exporter;
grant execute on function public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text),
  public.removal_notice(uuid, text, uuid), public.staff_reports(uuid, text) to atlas_app;
