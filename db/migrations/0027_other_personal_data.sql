-- Ticket 92 follow-up (owner ruling of 2026-11-09: "other personal data" may not stay unprotected; D-052). A request
-- about other personal data is now decided like the others, by a manual review with a defined result:
-- - the editor names the personal data (a person's name, a home address, a private number; up to 10 lines), and/or
--   chooses "town only" for a listing whose exact location is a person's home: its stored point is deleted and the
--   listing shows the town;
-- - each named value is kept as a keyed hash for this listing only (never the value; another listing, or another
--   business with the same digits, is not affected), so it is refused when proposed again in any field of this
--   listing, by an owner, a correction or an import (is_erased); and it is scrubbed from the listing's description,
--   status reason and search aliases, its revisions, requests and audit reasons, as in 0026;
-- - approval needs at least one named value or the town-only choice, so it always does something; a named value the
--   listing shows as its public email or phone is removed from it too;
-- - town only marks the listing (`location_withheld_at`), so an import or a later edit cannot quietly put a point
--   back (tickets 52, 57), and an audit event records the decision's shape: how many values were named and whether
--   town only was used, never the values.
-- Guards against blocking business information: a named value must be specific (two words, a word of six letters or
-- more, or a number of six digits or more; a short first name alone cannot be named, only with the surname), and one
-- that is part of the business's name or website, its place's name or a specialty's name is refused: those are not a
-- person's detail, and are changed through a correction or a rename (ticket 31), never by a privacy request. The same
-- guards now apply to a description's named values.
-- Also scrubbed: the listing's claims (the claimant's notes, reasons, staff notes) and the suggestions that led to it
-- or point at it. Rollback, in a new migration: recreate 0026's erase_detail and decide_report (owners, grants); drop
-- the policies and revoke the grants below; drop location_withheld_at. Scrubbed text and deleted points stay as they are.

alter table public.shops add column location_withheld_at timestamptz;
comment on column public.shops.location_withheld_at is
  'Ticket 92 / D-059: a home address was removed on request ("town only"); no point may be set again without an editor.';
grant update (location, location_precision, aliases, location_withheld_at) on public.shops to report_reviewer;
grant update (evidence_url) on public.reports to report_reviewer;
grant select (label, aliases_nl, aliases_fr) on public.taxonomy_terms to report_reviewer;
-- A claim's or a suggestion's text about the listing is scrubbed too.
grant select (shop_id, notes, decision_reason, internal_note, override_reason),
      update (notes, decision_reason, internal_note, override_reason)
  on public.claims to report_reviewer;
create policy "report reviewer reads claims" on public.claims for select to report_reviewer using (true);
create policy "report reviewer scrubs claims" on public.claims for update to report_reviewer
  using (true) with check (true);
grant select (shop_id, hinted_shop_id, possible_duplicate_of, identification, context, decision_reason, internal_note),
      update (identification, context, decision_reason, internal_note)
  on public.submissions to report_reviewer;
create policy "report reviewer reads suggestions" on public.submissions for select to report_reviewer
  using (true);
create policy "report reviewer scrubs suggestions" on public.submissions for update to report_reviewer
  using (true) with check (true);
create policy "report reviewer reads specialty names" on public.taxonomy_terms for select to report_reviewer
  using (true);
-- Never select on the point: it is only deleted.
grant select (location_precision, aliases) on public.shops to report_reviewer;

drop function public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text);
drop function public.erase_detail(uuid, public.report_field, uuid, uuid, text, text, text, text);

-- 0026's erase_detail, deciding other personal data too.
create function public.erase_detail(listing uuid, detail public.report_field, report uuid, actor uuid,
                                    replacement text, erase text, why text, memo text, coarsen boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  old text;
  new_value text := nullif(trim(replacement), '');
  erased text[];
  value text;
  pattern text;
  place_country text := public.erasure_country(listing); -- not `country`: places has a column of that name
  business text;
  changed boolean := false;
begin
  if detail not in ('public_email', 'public_phone', 'description', 'other')
     or (coalesce(coarsen, false) and detail <> 'other') then
    raise exception 'value' using errcode = '22023';
  end if;
  if detail = 'other' then
    new_value := null; -- no replacement text for other personal data
  end if;
  select case detail when 'public_email' then s.public_email when 'public_phone' then s.public_phone
                     when 'description' then s.description else '' end,
         concat_ws(' ', s.name, s.website)
  into old, business from public.shops s where s.id = listing for update;
  if old is null then -- removed meanwhile: the value the listing showed last
    select v.before into old from public.shop_revisions v
    where v.shop_id = listing and v.field = detail and v.before is not null and v.before !~ '^\[removed'
    order by v.created_at desc limit 1;
  end if;
  if old is null then
    raise exception 'empty' using errcode = '22023';
  end if;
  if detail in ('description', 'other') then
    -- The personal data the editor names, one per line (up to 10). The description's must be in the old text and none
    -- in the new one; other personal data may be anywhere, or not on the listing yet (it is then only blocked).
    select coalesce(array_agg(distinct trim(l)), '{}') into erased
    from regexp_split_to_table(coalesce(erase, ''), '\n') l where public.erased_words(l, place_country) <> '';
    if cardinality(erased) > 10 or (detail = 'description' and cardinality(erased) = 0)
       or (detail = 'other' and cardinality(erased) = 0 and not coalesce(coarsen, false))
       or char_length(new_value) > 1000 or exists (
      select from unnest(erased) e
      where char_length(e) > 200
         or (detail = 'description'
             and (strpos(' ' || public.erased_words(old, place_country) || ' ', ' ' || public.erased_words(e, place_country) || ' ') = 0
                  or strpos(' ' || public.erased_words(coalesce(new_value, ''), place_country) || ' ',
                            ' ' || public.erased_words(e, place_country) || ' ') > 0))
    ) then
      raise exception 'value' using errcode = '22023';
    end if;
    -- Specific enough not to block ordinary words: two words, a word of six letters or more, or a number of six
    -- digits or more.
    if exists (select from unnest(erased) e
               where public.erased_words(e, place_country) !~ ' '
                 and public.erased_words(e, place_country) !~ '^([^0-9]{6,}|[0-9]{6,})$') then
      raise exception 'vague' using errcode = '22023';
    end if;
    -- The business's name and website, its place's names and the specialties' names are not a person's detail (D-052):
    -- changed separately, never blocked by a privacy request.
    if exists (
      select from unnest(erased) e
      where business ~* public.erased_pattern(e, place_country)
         or exists (select from public.taxonomy_terms t, unnest(array[t.label] || t.aliases_nl || t.aliases_fr) name
                    where public.erased_words(name, place_country) = public.erased_words(e, place_country))
         or exists (select from public.places p,
                           unnest(array[p.name_en, p.name_nl, p.name_fr, p.name_de] || p.aliases) name
                    where name is not null
                      and public.erased_words(name, place_country) = public.erased_words(e, place_country))
    ) then
      raise exception 'business_field' using errcode = '22023';
    end if;
  elsif public.erased_words(old, place_country) = '' then
    raise exception 'value' using errcode = '22023'; -- nothing to recognise it by
  else
    erased := array[old];
    new_value := null;
  end if;
  if exists (select from unnest(erased) e
             where concat_ws(' ', why, memo) ~* public.erased_pattern(e, place_country)) then
    raise exception 'names_detail' using errcode = '22023';
  end if;
  insert into public.erased_details (shop_id, field, value_hash, words, report_id)
  select listing, detail, public.erased_hash(public.erased_words(e, place_country)),
         cardinality(string_to_array(public.erased_words(e, place_country), ' ')), report
  from unnest(erased) e
  on conflict do nothing;
  update public.shops s set
    public_email = case when detail = 'public_email' then null else s.public_email end,
    public_phone = case when detail = 'public_phone' then null else s.public_phone end,
    description = case when detail = 'description' then new_value else s.description end,
    updated_at = now()
  where s.id = listing and detail <> 'other';
  changed := detail <> 'other';
  -- Named values the listing shows as its public email or phone go too, each with its revision.
  update public.shops s set public_email = null, updated_at = now()
  where s.id = listing and public.is_erased(listing, s.public_email);
  if found then
    changed := true;
    insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
    values (listing, 'public_email', '[removed on request]', null, report, actor);
  end if;
  update public.shops s set public_phone = null, updated_at = now()
  where s.id = listing and public.is_erased(listing, s.public_phone);
  if found then
    changed := true;
    insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
    values (listing, 'public_phone', '[removed on request]', null, report, actor);
  end if;
  -- A home address: the stored point is deleted and an exact listing shows its town (a hidden one stays hidden); the
  -- listing is marked so no point comes back without an editor.
  if coalesce(coarsen, false) then
    update public.shops s
    set location = null,
        location_precision = case when s.location_precision = 'exact' then 'city' else s.location_precision end,
        location_withheld_at = now(), updated_at = now()
    where s.id = listing;
    changed := true;
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'privacy.erased',
          jsonb_build_object('report', report, 'shop', listing, 'field', detail, 'named', cardinality(erased),
                             'town_only', coalesce(coarsen, false)));
  -- Waiting proposals and corrections that carry the value are rejected with the editor's reason.
  with dropped as (
    update public.reports x
    set status = 'rejected', decided_at = now(), decided_by = actor, decision_reason = why
    where x.shop_id = listing and x.kind = 'correction' and x.status = 'pending'
      and public.is_erased(listing, x.suggested_value)
    returning x.id, x.owner_id
  )
  insert into public.audit_events (actor, action, details)
  select actor::text, 'report.rejected',
         jsonb_build_object('report', d.id, 'shop', listing, 'kind', 'correction', 'field', detail,
                            'owner', d.owner_id is not null, 'applied', false, 'erased', true, 'with', report)
  from dropped d;
  -- The value leaves the listing's other text and every copy the app keeps of its history.
  foreach value in array erased loop
    pattern := public.erased_pattern(value, place_country);
    continue when pattern is null;
    update public.shops s
    set description = regexp_replace(s.description, pattern, '[removed on request]', 'gi'),
        status_reason = regexp_replace(s.status_reason, pattern, '[removed on request]', 'gi'),
        aliases = array(select a from unnest(s.aliases) a where a !~* pattern)
    where s.id = listing
      and (s.description ~* pattern or s.status_reason ~* pattern
           or exists (select from unnest(s.aliases) a where a ~* pattern));
    changed := changed or found;
    update public.shop_revisions v
    set before = regexp_replace(v.before, pattern, '[removed on request]', 'gi'),
        after = regexp_replace(v.after, pattern, '[removed on request]', 'gi')
    where v.shop_id = listing and (v.before ~* pattern or v.after ~* pattern);
    update public.reports x
    set evidence_url = case when x.evidence_url::text ~* pattern then null else x.evidence_url end,
        details = left(regexp_replace(x.details, pattern, '[removed on request]', 'gi'), 1000),
        suggested_value = left(regexp_replace(x.suggested_value, pattern, '[removed on request]', 'gi'), 500),
        decision_reason = regexp_replace(x.decision_reason, pattern, '[removed on request]', 'gi'),
        internal_note = left(regexp_replace(x.internal_note, pattern, '[removed on request]', 'gi'), 2000)
    where x.shop_id = listing
      and (x.details ~* pattern or x.suggested_value ~* pattern or x.decision_reason ~* pattern
           or x.internal_note ~* pattern or x.evidence_url::text ~* pattern);
    update public.claims c
    set notes = left(regexp_replace(c.notes, pattern, '[removed on request]', 'gi'), 600),
        decision_reason = regexp_replace(c.decision_reason, pattern, '[removed on request]', 'gi'),
        internal_note = left(regexp_replace(c.internal_note, pattern, '[removed on request]', 'gi'), 2000),
        override_reason = regexp_replace(c.override_reason, pattern, '[removed on request]', 'gi')
    where c.shop_id = listing
      and (c.notes ~* pattern or c.decision_reason ~* pattern or c.internal_note ~* pattern
           or c.override_reason ~* pattern);
    update public.submissions n
    set identification = left(regexp_replace(n.identification, pattern, '[removed on request]', 'gi'), 1000),
        context = left(regexp_replace(n.context, pattern, '[removed on request]', 'gi'), 2000),
        decision_reason = regexp_replace(n.decision_reason, pattern, '[removed on request]', 'gi'),
        internal_note = left(regexp_replace(n.internal_note, pattern, '[removed on request]', 'gi'), 2000)
    where listing in (n.shop_id, n.hinted_shop_id, n.possible_duplicate_of)
      and (n.identification ~* pattern or n.context ~* pattern or n.decision_reason ~* pattern
           or n.internal_note ~* pattern);
    update public.audit_events a
    set details = jsonb_set(a.details, '{reason}',
                            to_jsonb(regexp_replace(a.details ->> 'reason', pattern, '[removed on request]', 'gi')))
    where a.details ->> 'shop' = listing::text and a.details ->> 'reason' ~* pattern;
  end loop;
  insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
  values (listing, detail, '[removed on request]', new_value, report, actor);
  return changed;
end
$$;

-- 0026's decide_report, passing the town-only choice.
create function public.decide_report(actor uuid, session_token text, report uuid,
                                     decision public.report_status, reason text, note text,
                                     replacement text default null, erase text default null,
                                     coarsen boolean default false)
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
    -- Ticket 92: a value erased on request never comes back through a correction or an owner's proposal: the report is
    -- rejected with the editor's reason and its value scrubbed.
    if public.is_erased(r.shop_id, r.suggested_value) then
      update public.reports x
      set status = 'rejected', decided_at = now(), decided_by = actor, decision_reason = why, internal_note = memo,
          suggested_value = '[removed on request]'
      where x.id = report;
      insert into public.audit_events (actor, action, details)
      values (actor::text, 'report.rejected',
              jsonb_build_object('report', report, 'shop', r.shop_id, 'kind', r.kind, 'field', r.field,
                                 'owner', r.owner_id is not null, 'applied', false, 'erased', true, 'reason', why,
                                 'noted', memo is not null));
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
      applied := public.erase_detail(r.shop_id, r.field, report, actor, replacement, erase, why, memo, coarsen);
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

grant create on schema public to report_reviewer;
alter function public.erase_detail(uuid, public.report_field, uuid, uuid, text, text, text, text, boolean)
  owner to report_reviewer;
alter function public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text, boolean)
  owner to report_reviewer;
revoke create on schema public from report_reviewer;
grant execute on function public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text, boolean)
  to atlas_app;
