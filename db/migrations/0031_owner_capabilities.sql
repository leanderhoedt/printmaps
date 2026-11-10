-- Ticket 51 (FR-026, FR-029, FR-015; spec §8 scenario 6; docs/05 "downgrade when evidence is withdrawn"; D-016):
-- owners say what they make and whether they do it in-house; editors decide; only an editor's documented check says
-- "Editor checked". The evidence levels stay apart: what an owner reports becomes `owner_declared` (shown "Owner
-- reported · {date}") once an editor approves it, never more; an import keeps its source until something replaces it;
-- `editor_verified` comes only from check_capability, with an evidence link, and withdrawing that check puts the row
-- back exactly as it was before (level, date, source). Nothing is verified automatically.
-- - capability_proposals: an owner's changes to a listing's capabilities (active process, product and finishing terms
--   only), one pending per owner and listing, replaced by a newer one; only what differs from the listing is kept.
-- - capability_checks: an editor's check (an evidence link, an optional note), what it replaced, and its withdrawal.
--   An owner's approved change to a checked capability ends that check: the owner's new word is not what was checked.
--   A check follows its capability row when a merge moves the row (ticket 31).
-- - A proposal counts only while its author manages the listing: when the ownership ends (ticket 49) or moves in a
--   merge (ticket 31), a trigger rejects it with that reason, as ending an ownership rejects the owner's pending
--   reports (0019); the queue and an approval check it again ('stale'). A replaced proposal gets a new id, so an editor's
--   page showing the older one gets 'conflict'. Approved changes are dated when the owner sent them.
-- - Functions as their own owner, capability_keeper: owner_capabilities and propose_capabilities (the owner's live
--   session and membership, check_shop_owner), staff_capability_proposals, decide_capability_proposal,
--   staff_capabilities, check_capability and withdraw_capability_check (check_listing_staff). Each writes its audit
--   event; approved changes are revisions (`shop_revisions`, field `capability`) and date the last owner update.
-- - personal_data_export (0026) includes an account's capability updates (ticket 59, FR-052.6).
-- Rollback, in a new migration: restore 0026's personal_data_export, drop the two triggers, the eight functions,
-- capability_text, follow_capability_checks and reject_orphaned_proposals, the two tables, the policies and grants below and the role;
-- capability rows changed through them stay, and their revisions and audit events record each change.

do $$
begin
  if not exists (select from pg_roles where rolname = 'capability_keeper') then
    create role capability_keeper nologin noinherit;
  end if;
end
$$;
grant capability_keeper to current_user;

create table public.capability_proposals (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  owner_id uuid not null references auth."user" (id) on delete cascade,
  changes jsonb not null check (jsonb_typeof(changes) = 'object' and changes <> '{}'::jsonb),
  status public.report_status not null default 'pending',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  decision_reason text,
  -- No decided_by: the system's rejection when the author's ownership ends.
  constraint capability_proposals_decision check (
    (status = 'pending') = (decided_at is null) and (status = 'pending' or decision_reason is not null))
);
create unique index capability_proposals_pending on public.capability_proposals (shop_id, owner_id)
  where status = 'pending';
alter table public.capability_proposals enable row level security;

create table public.capability_checks (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops (id) on delete cascade,
  term_id text not null references public.taxonomy_terms (id),
  evidence_url public.web_address not null,
  note text check (char_length(note) <= 500),
  checked_by uuid not null,
  checked_at timestamptz not null default now(),
  previous_level public.evidence_level not null,
  previous_confirmed_at date not null,
  previous_source_id uuid references public.sources (id),
  withdrawn_at timestamptz,
  withdrawn_by uuid,
  withdrawn_reason text,
  constraint capability_checks_withdrawal check ((withdrawn_at is null) = (withdrawn_reason is null))
);
create unique index capability_checks_active on public.capability_checks (shop_id, term_id)
  where withdrawn_at is null;
alter table public.capability_checks enable row level security;

create policy "keeper reads listings" on public.shops for select to capability_keeper using (true);
create policy "keeper dates owner updates" on public.shops for update to capability_keeper
  using (true) with check (true);
grant select (id, slug, name, last_owner_update_at), update (last_owner_update_at, updated_at) on public.shops to capability_keeper;
create policy "keeper reads terms" on public.taxonomy_terms for select to capability_keeper using (true);
grant select (id, kind, label, active, sort) on public.taxonomy_terms to capability_keeper;
create policy "keeper keeps capabilities" on public.shop_capabilities for all to capability_keeper
  using (true) with check (true);
grant select, insert (shop_id, term_id, provision, evidence_level, confirmed_at, source_id),
      update (provision, evidence_level, confirmed_at, source_id), delete
  on public.shop_capabilities to capability_keeper;
create policy "keeper keeps proposals" on public.capability_proposals for all to capability_keeper
  using (true) with check (true);
grant select, insert (shop_id, owner_id, changes),
      update (changes, created_at, status, decided_at, decided_by, decision_reason), delete
  on public.capability_proposals to capability_keeper;
create policy "keeper keeps checks" on public.capability_checks for all to capability_keeper
  using (true) with check (true);
grant select,
      insert (shop_id, term_id, evidence_url, note, checked_by, previous_level, previous_confirmed_at,
              previous_source_id),
      update (shop_id, withdrawn_at, withdrawn_by, withdrawn_reason)
  on public.capability_checks to capability_keeper;
create policy "keeper checks owners" on public.shop_memberships for select to capability_keeper using (true);
grant select (shop_id, user_id) on public.shop_memberships to capability_keeper;
create policy "keeper records revisions" on public.shop_revisions for insert to capability_keeper with check (true);
grant insert (shop_id, field, before, after, actor) on public.shop_revisions to capability_keeper;
create policy "keeper audits changes" on public.audit_events for insert to capability_keeper with check (true);
grant insert (actor, action, details) on public.audit_events to capability_keeper;
-- The session checks run as their own owners (listing_publisher, owner_editor): this role reads no session or factor.
grant execute on function public.check_listing_staff(uuid, text), public.listing_reason(text),
                          public.check_shop_owner(uuid, text, uuid) to capability_keeper;

-- A capability row as a revision's text: "foil: outsourced (owner_declared, 2026-11-10)".
create function public.capability_text(term text, provision public.provision, level public.evidence_level,
                                       confirmed date)
returns text language sql immutable set search_path = '' as $$
  select term || ': ' || provision::text || ' (' || level::text || ', ' || confirmed::text || ')'
$$;

-- The owner's view of what the listing says it makes, every term, with its evidence.
create function public.owner_capabilities(actor uuid, session_token text, listing uuid)
returns table (term_id text, provision public.provision, evidence_level public.evidence_level, confirmed_at date)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_shop_owner(actor, session_token, listing);
  return query
    select c.term_id, c.provision, c.evidence_level, c.confirmed_at
    from public.shop_capabilities c where c.shop_id = listing order by c.term_id;
end
$$;

-- The owner's pending proposal for the listing, if any.
create function public.owner_capability_proposal(actor uuid, session_token text, listing uuid)
returns table (changes jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_shop_owner(actor, session_token, listing);
  return query
    select p.changes, p.created_at from public.capability_proposals p
    where p.shop_id = listing and p.owner_id = actor and p.status = 'pending';
end
$$;

-- `wanted`: an object of active process, product and finishing term ids, each "in_house", "outsourced", "unknown" or
-- null (not offered). Keeps what differs from the listing now as the owner's pending proposal (replacing an earlier
-- one), and returns 'sent'; when nothing differs, drops an earlier pending one and returns 'unchanged'. Raises 22023
-- for anything else. The owner never names an evidence level: an approval makes it owner_declared.
create function public.propose_capabilities(actor uuid, session_token text, listing uuid, wanted jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  changed jsonb;
  made uuid;
begin
  perform public.check_shop_owner(actor, session_token, listing);
  if wanted is null or jsonb_typeof(wanted) <> 'object' or (select count(*) from jsonb_object_keys(wanted)) > 200
     or exists (
       select from jsonb_each(wanted) w
       left join public.taxonomy_terms t on t.id = w.key and t.active and t.kind in ('process', 'product', 'finishing')
       where t.id is null
          or (jsonb_typeof(w.value) <> 'null'
              and (jsonb_typeof(w.value) <> 'string' or w.value #>> '{}' not in ('in_house', 'outsourced', 'unknown')))
     ) then
    raise exception 'capabilities' using errcode = '22023';
  end if;
  select coalesce(jsonb_object_agg(w.key, w.value), '{}'::jsonb) into changed
  from jsonb_each(wanted) w
  left join public.shop_capabilities c on c.shop_id = listing and c.term_id = w.key
  where case when jsonb_typeof(w.value) = 'null' then c.term_id is not null
             else c.provision is distinct from (w.value #>> '{}')::public.provision end;
  if changed = '{}'::jsonb then
    delete from public.capability_proposals p
    where p.shop_id = listing and p.owner_id = actor and p.status = 'pending';
    return 'unchanged';
  end if;
  -- A newer proposal is a new one (a new id), so an editor's page showing the older one cannot approve this one. Two
  -- sends at once (a double click): the one that inserts first stands.
  delete from public.capability_proposals p
  where p.shop_id = listing and p.owner_id = actor and p.status = 'pending';
  insert into public.capability_proposals (shop_id, owner_id, changes) values (listing, actor, changed)
  on conflict (shop_id, owner_id) where status = 'pending' do nothing
  returning id into made;
  if made is null then
    return 'sent';
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'capability.proposed',
          jsonb_build_object('proposal', made, 'shop', listing, 'terms', (select count(*) from jsonb_object_keys(changed))));
  return 'sent';
end
$$;

-- The editors' queue: every pending owner proposal, oldest first, with its listing. Never the owner's address.
create function public.staff_capability_proposals(actor uuid, session_token text)
returns table (id uuid, shop_id uuid, shop_name text, shop_slug text, changes jsonb, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select p.id, p.shop_id, s.name, s.slug, p.changes, p.created_at
    from public.capability_proposals p join public.shops s on s.id = p.shop_id
    where p.status = 'pending'
      and exists (select from public.shop_memberships m where m.shop_id = p.shop_id and m.user_id = p.owner_id)
    order by p.created_at, p.id;
end
$$;

-- Approves (each change still differing is applied as owner_declared, dated when the owner sent it; a removal deletes
-- the row; a checked capability the owner changes or removes loses its check) or rejects a pending proposal, with a
-- reason. Returns 'done' with the listing; 'conflict' when it is no longer pending; 'stale' for an approval when its
-- author no longer manages the listing (a rejection is still possible). Raises 22023 for another decision or a reason out of bounds.
create function public.decide_capability_proposal(actor uuid, session_token text, proposal uuid,
                                                  decision public.report_status, reason text)
returns table (outcome text, shop uuid)
language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  p record;
  change record;
  held record;
  wanted public.provision;
  day date;
  applied integer := 0;
begin
  perform public.check_listing_staff(actor, session_token);
  if decision is null or decision not in ('approved', 'rejected') then
    raise exception 'decision' using errcode = '22023';
  end if;
  select x.shop_id, x.owner_id, x.changes, x.created_at into p from public.capability_proposals x
  where x.id = proposal and x.status = 'pending' for update;
  if not found then
    return query select 'conflict', null::uuid;
    return;
  end if;
  if decision = 'approved'
     and not exists (select from public.shop_memberships m where m.shop_id = p.shop_id and m.user_id = p.owner_id) then
    return query select 'stale', p.shop_id;
    return;
  end if;
  day := p.created_at::date;
  if decision = 'approved' then
    for change in select w.key as term, w.value from jsonb_each(p.changes) w order by w.key loop
      select c.provision, c.evidence_level, c.confirmed_at into held from public.shop_capabilities c
      where c.shop_id = p.shop_id and c.term_id = change.term for update;
      wanted := case when jsonb_typeof(change.value) = 'null' then null else (change.value #>> '{}')::public.provision end;
      continue when (wanted is null and held is null) or (wanted is not null and held.provision = wanted);
      if wanted is null then
        delete from public.shop_capabilities c where c.shop_id = p.shop_id and c.term_id = change.term;
      else
        insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, confirmed_at, source_id)
        values (p.shop_id, change.term, wanted, 'owner_declared', day, null)
        on conflict (shop_id, term_id) do update
        set provision = excluded.provision, evidence_level = 'owner_declared', confirmed_at = day, source_id = null;
      end if;
      update public.capability_checks k
      set withdrawn_at = now(), withdrawn_by = actor, withdrawn_reason = 'Superseded by an owner update'
      where k.shop_id = p.shop_id and k.term_id = change.term and k.withdrawn_at is null;
      insert into public.shop_revisions (shop_id, field, before, after, actor)
      values (p.shop_id, 'capability',
              case when held is not null
                then public.capability_text(change.term, held.provision, held.evidence_level, held.confirmed_at)
              end,
              case when wanted is not null then public.capability_text(change.term, wanted, 'owner_declared', day) end,
              actor);
      applied := applied + 1;
    end loop;
    if applied > 0 then
      update public.shops s set last_owner_update_at = greatest(s.last_owner_update_at, day), updated_at = now()
      where s.id = p.shop_id;
    end if;
  end if;
  update public.capability_proposals x
  set status = decision, decided_at = now(), decided_by = actor, decision_reason = why
  where x.id = proposal;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'capability.' || decision::text,
          jsonb_build_object('proposal', proposal, 'shop', p.shop_id, 'applied', applied, 'reason', why));
  return query select 'done', p.shop_id;
end
$$;

-- The editor's view of a listing's capabilities, every term, with the active check's evidence.
create function public.staff_capabilities(actor uuid, session_token text, listing uuid)
returns table (term_id text, label text, kind public.taxonomy_kind, active boolean, provision public.provision,
               evidence_level public.evidence_level, confirmed_at date, evidence_url text, note text,
               checked_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select c.term_id, t.label, t.kind, t.active, c.provision, c.evidence_level, c.confirmed_at,
           k.evidence_url::text, k.note, k.checked_at
    from public.shop_capabilities c
    join public.taxonomy_terms t on t.id = c.term_id
    left join public.capability_checks k on k.shop_id = c.shop_id and k.term_id = c.term_id and k.withdrawn_at is null
    where c.shop_id = listing
    order by t.kind, t.sort, t.id;
end
$$;

-- An editor's documented check of the provision they saw (`seen`): the capability becomes editor_verified today, with
-- the evidence link (a public web address) and an optional note, and a revision. Returns 'done', or 'conflict' when it is
-- already checked or its provision is no longer the one seen. Raises 22023 for a listing without that capability, an
-- evidence link that is no public web address, or a note over 500 characters.
create function public.check_capability(actor uuid, session_token text, listing uuid, term text,
                                        seen public.provision, evidence text, note text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  held record;
  link public.web_address;
  memo text := nullif(trim(note), '');
begin
  perform public.check_listing_staff(actor, session_token);
  begin
    link := trim(evidence)::public.web_address;
  exception when check_violation or not_null_violation then
    raise exception 'evidence' using errcode = '22023';
  end;
  if link is null or char_length(memo) > 500 then
    raise exception 'evidence' using errcode = '22023';
  end if;
  select c.provision, c.evidence_level, c.confirmed_at, c.source_id into held from public.shop_capabilities c
  where c.shop_id = listing and c.term_id = term for update;
  if not found then
    raise exception 'capability' using errcode = '22023';
  end if;
  if held.evidence_level = 'editor_verified' or held.provision is distinct from seen then
    return 'conflict';
  end if;
  insert into public.capability_checks (shop_id, term_id, evidence_url, note, checked_by, previous_level,
                                        previous_confirmed_at, previous_source_id)
  values (listing, term, link, memo, actor, held.evidence_level, held.confirmed_at, held.source_id);
  update public.shop_capabilities c set evidence_level = 'editor_verified', confirmed_at = current_date
  where c.shop_id = listing and c.term_id = term;
  insert into public.shop_revisions (shop_id, field, before, after, actor)
  values (listing, 'capability', public.capability_text(term, held.provision, held.evidence_level, held.confirmed_at),
          public.capability_text(term, held.provision, 'editor_verified', current_date), actor);
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'capability.checked', jsonb_build_object('shop', listing, 'term', term, 'noted', memo is not null));
  return 'done';
end
$$;

-- Withdraws the active check, with a reason: the capability is again exactly as it was before the check, with a
-- revision. Returns 'done'; 'conflict' when it is not checked; 'unrecorded' for an editor_verified row with no check
-- record (written outside check_capability), which cannot be undone exactly. The demo fixtures' checks have records.
create function public.withdraw_capability_check(actor uuid, session_token text, listing uuid, term text,
                                                 reason text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  held record;
  k record;
begin
  perform public.check_listing_staff(actor, session_token);
  -- The row first, then its check: the order an approval takes them in, so the two never deadlock.
  select c.provision, c.evidence_level, c.confirmed_at into held from public.shop_capabilities c
  where c.shop_id = listing and c.term_id = term for update;
  if not found or held.evidence_level <> 'editor_verified' then
    return 'conflict';
  end if;
  select x.id, x.previous_level, x.previous_confirmed_at, x.previous_source_id into k
  from public.capability_checks x
  where x.shop_id = listing and x.term_id = term and x.withdrawn_at is null for update;
  if not found then
    return 'unrecorded';
  end if;
  update public.shop_capabilities c
  set evidence_level = k.previous_level, confirmed_at = k.previous_confirmed_at, source_id = k.previous_source_id
  where c.shop_id = listing and c.term_id = term;
  update public.capability_checks x set withdrawn_at = now(), withdrawn_by = actor, withdrawn_reason = why
  where x.id = k.id;
  insert into public.shop_revisions (shop_id, field, before, after, actor)
  values (listing, 'capability', public.capability_text(term, held.provision, held.evidence_level, held.confirmed_at),
          public.capability_text(term, held.provision, k.previous_level, k.previous_confirmed_at), actor);
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'capability.check_withdrawn',
          jsonb_build_object('shop', listing, 'term', term, 'to', k.previous_level, 'reason', why));
  return 'done';
end
$$;

-- When an ownership ends or moves (tickets 49 and 31), the owner's pending proposals for that listing are rejected.
create function public.reject_orphaned_proposals() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.capability_proposals p
  set status = 'rejected', decided_at = now(), decision_reason = 'The owner no longer manages the listing'
  where p.shop_id = old.shop_id and p.owner_id = old.user_id and p.status = 'pending';
  return null;
end
$$;
create trigger shop_memberships_reject_proposals after delete or update of shop_id on public.shop_memberships
  for each row execute function public.reject_orphaned_proposals();

-- A check follows its capability row when a merge moves the row to the listing kept (ticket 31).
create function public.follow_capability_checks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.capability_checks k set shop_id = new.shop_id
  where k.shop_id = old.shop_id and k.term_id = old.term_id and k.withdrawn_at is null;
  return null;
end
$$;
create trigger shop_capabilities_follow_checks after update of shop_id on public.shop_capabilities
  for each row when (old.shop_id is distinct from new.shop_id) execute function public.follow_capability_checks();

grant create on schema public to capability_keeper;
alter function public.owner_capabilities(uuid, text, uuid) owner to capability_keeper;
alter function public.owner_capability_proposal(uuid, text, uuid) owner to capability_keeper;
alter function public.propose_capabilities(uuid, text, uuid, jsonb) owner to capability_keeper;
alter function public.staff_capability_proposals(uuid, text) owner to capability_keeper;
alter function public.decide_capability_proposal(uuid, text, uuid, public.report_status, text)
  owner to capability_keeper;
alter function public.staff_capabilities(uuid, text, uuid) owner to capability_keeper;
alter function public.check_capability(uuid, text, uuid, text, public.provision, text, text) owner to capability_keeper;
alter function public.withdraw_capability_check(uuid, text, uuid, text, text) owner to capability_keeper;
alter function public.follow_capability_checks() owner to capability_keeper;
alter function public.reject_orphaned_proposals() owner to capability_keeper;
revoke create on schema public from capability_keeper;
grant execute on function public.capability_text(text, public.provision, public.evidence_level, date)
  to capability_keeper;
grant execute on function public.owner_capabilities(uuid, text, uuid),
                          public.owner_capability_proposal(uuid, text, uuid),
                          public.propose_capabilities(uuid, text, uuid, jsonb),
                          public.staff_capability_proposals(uuid, text),
                          public.decide_capability_proposal(uuid, text, uuid, public.report_status, text),
                          public.staff_capabilities(uuid, text, uuid),
                          public.check_capability(uuid, text, uuid, text, public.provision, text, text),
                          public.withdraw_capability_check(uuid, text, uuid, text, text) to atlas_app;

-- 0026's personal_data_export, with the account's capability updates (ticket 59, FR-052.6).
create policy "data exporter reads capability updates" on public.capability_proposals for select to data_exporter
  using (true);
grant select (shop_id, owner_id, changes, status, created_at, decided_at, decision_reason)
  on public.capability_proposals to data_exporter;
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
      where e.value_hash = public.erased_hash(public.erased_words(wanted))), '[]'),
    'nomination_update_addresses', coalesce((
      select jsonb_agg(jsonb_build_object('suggested_shop', n.shop_name, 'website', n.website,
                                          'how_to_identify_it', n.identification, 'context', n.context,
                                          'purpose', c.purpose, 'given_at', c.given_at, 'status', n.status,
                                          'suggested_at', n.created_at, 'decided_at', n.decided_at,
                                          'decision_reason', n.decision_reason, 'listed_notice_at', n.live_notice_at)
                       order by c.given_at)
      from public.consents c join public.submissions n on n.id = c.submission_id
      where lower(c.email) = wanted), '[]'),
    -- Ticket 51: what the account proposed a listing makes, and what became of it.
    'capability_updates', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'changes', p.changes, 'status', p.status,
                                          'sent_at', p.created_at, 'decided_at', p.decided_at,
                                          'decision_reason', p.decision_reason)
                       order by p.created_at)
      from public.capability_proposals p join public.shops s on s.id = p.shop_id where p.owner_id = account), '[]'),
    'audit_trail', coalesce((
      select jsonb_agg(jsonb_build_object('action', e.action, 'at', e.at) order by e.at)
      from public.audit_events e
      where e.actor = account::text or e.subject_user = account or strpos(e.details::text, account::text) > 0), '[]'));

  insert into public.audit_events (actor, action, subject_user, details)
  values (actor::text, 'privacy.exported', account, jsonb_build_object('account_found', account is not null));
  return export;
end
$$;
