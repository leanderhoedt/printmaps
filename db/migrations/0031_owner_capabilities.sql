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
-- - Functions as their own owner, capability_keeper: owner_capabilities and propose_capabilities (the owner's live
--   session and membership, check_shop_owner), staff_capability_proposals, decide_capability_proposal,
--   staff_capabilities, check_capability and withdraw_capability_check (check_listing_staff). Each writes its audit
--   event; approved changes are revisions (`shop_revisions`, field `capability`) and date the last owner update.
-- Rollback, in a new migration: drop the eight functions and capability_text, the two tables, the policies and grants below and the role;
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
  constraint capability_proposals_decision check (
    (status = 'pending') = (decided_at is null)
    and (status = 'pending' or (decided_by is not null and decision_reason is not null)))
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
grant select (id, slug, name), update (last_owner_update_at, updated_at) on public.shops to capability_keeper;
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
      update (withdrawn_at, withdrawn_by, withdrawn_reason)
  on public.capability_checks to capability_keeper;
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
  insert into public.capability_proposals (shop_id, owner_id, changes) values (listing, actor, changed)
  on conflict (shop_id, owner_id) where status = 'pending'
  do update set changes = excluded.changes, created_at = now()
  returning id into made;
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
    where p.status = 'pending' order by p.created_at, p.id;
end
$$;

-- Approves (each change still differing is applied as owner_declared today; a removal deletes the row; a checked
-- capability the owner changes or removes loses its check) or rejects a pending proposal, with a reason. Returns
-- 'done', or 'conflict' when it is no longer pending. Raises 22023 for another decision or a reason out of bounds.
create function public.decide_capability_proposal(actor uuid, session_token text, proposal uuid,
                                                  decision public.report_status, reason text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  p record;
  change record;
  held record;
  wanted public.provision;
  applied integer := 0;
begin
  perform public.check_listing_staff(actor, session_token);
  if decision is null or decision not in ('approved', 'rejected') then
    raise exception 'decision' using errcode = '22023';
  end if;
  select x.shop_id, x.changes into p from public.capability_proposals x
  where x.id = proposal and x.status = 'pending' for update;
  if not found then
    return 'conflict';
  end if;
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
        values (p.shop_id, change.term, wanted, 'owner_declared', current_date, null)
        on conflict (shop_id, term_id) do update
        set provision = excluded.provision, evidence_level = 'owner_declared', confirmed_at = current_date,
            source_id = null;
      end if;
      update public.capability_checks k
      set withdrawn_at = now(), withdrawn_by = actor, withdrawn_reason = 'Superseded by an owner update'
      where k.shop_id = p.shop_id and k.term_id = change.term and k.withdrawn_at is null;
      insert into public.shop_revisions (shop_id, field, before, after, actor)
      values (p.shop_id, 'capability',
              case when held is not null
                then public.capability_text(change.term, held.provision, held.evidence_level, held.confirmed_at)
              end,
              case when wanted is not null
                then public.capability_text(change.term, wanted, 'owner_declared', current_date)
              end,
              actor);
      applied := applied + 1;
    end loop;
    if applied > 0 then
      update public.shops s set last_owner_update_at = current_date, updated_at = now() where s.id = p.shop_id;
    end if;
  end if;
  update public.capability_proposals x
  set status = decision, decided_at = now(), decided_by = actor, decision_reason = why
  where x.id = proposal;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'capability.' || decision::text,
          jsonb_build_object('proposal', proposal, 'shop', p.shop_id, 'applied', applied, 'reason', why));
  return 'done';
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

-- An editor's documented check: the capability becomes editor_verified today, with the evidence link (a public web
-- address) and an optional note. Returns 'done', or 'conflict' when it is already checked. Raises 22023 for a listing
-- without that capability, an evidence link that is no public web address, or a note over 500 characters.
create function public.check_capability(actor uuid, session_token text, listing uuid, term text, evidence text,
                                        note text)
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
  select c.evidence_level, c.confirmed_at, c.source_id into held from public.shop_capabilities c
  where c.shop_id = listing and c.term_id = term for update;
  if not found then
    raise exception 'capability' using errcode = '22023';
  end if;
  if held.evidence_level = 'editor_verified' then
    return 'conflict';
  end if;
  insert into public.capability_checks (shop_id, term_id, evidence_url, note, checked_by, previous_level,
                                        previous_confirmed_at, previous_source_id)
  values (listing, term, link, memo, actor, held.evidence_level, held.confirmed_at, held.source_id);
  update public.shop_capabilities c set evidence_level = 'editor_verified', confirmed_at = current_date
  where c.shop_id = listing and c.term_id = term;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'capability.checked', jsonb_build_object('shop', listing, 'term', term, 'noted', memo is not null));
  return 'done';
end
$$;

-- Withdraws the active check, with a reason: the capability is again exactly as it was before the check.
create function public.withdraw_capability_check(actor uuid, session_token text, listing uuid, term text,
                                                 reason text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  k record;
begin
  perform public.check_listing_staff(actor, session_token);
  select x.id, x.previous_level, x.previous_confirmed_at, x.previous_source_id into k
  from public.capability_checks x
  where x.shop_id = listing and x.term_id = term and x.withdrawn_at is null for update;
  if not found then
    return 'conflict';
  end if;
  update public.shop_capabilities c
  set evidence_level = k.previous_level, confirmed_at = k.previous_confirmed_at, source_id = k.previous_source_id
  where c.shop_id = listing and c.term_id = term;
  update public.capability_checks x set withdrawn_at = now(), withdrawn_by = actor, withdrawn_reason = why
  where x.id = k.id;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'capability.check_withdrawn',
          jsonb_build_object('shop', listing, 'term', term, 'to', k.previous_level, 'reason', why));
  return 'done';
end
$$;

grant create on schema public to capability_keeper;
alter function public.owner_capabilities(uuid, text, uuid) owner to capability_keeper;
alter function public.owner_capability_proposal(uuid, text, uuid) owner to capability_keeper;
alter function public.propose_capabilities(uuid, text, uuid, jsonb) owner to capability_keeper;
alter function public.staff_capability_proposals(uuid, text) owner to capability_keeper;
alter function public.decide_capability_proposal(uuid, text, uuid, public.report_status, text)
  owner to capability_keeper;
alter function public.staff_capabilities(uuid, text, uuid) owner to capability_keeper;
alter function public.check_capability(uuid, text, uuid, text, text, text) owner to capability_keeper;
alter function public.withdraw_capability_check(uuid, text, uuid, text, text) owner to capability_keeper;
revoke create on schema public from capability_keeper;
grant execute on function public.capability_text(text, public.provision, public.evidence_level, date)
  to capability_keeper;
grant execute on function public.owner_capabilities(uuid, text, uuid),
                          public.owner_capability_proposal(uuid, text, uuid),
                          public.propose_capabilities(uuid, text, uuid, jsonb),
                          public.staff_capability_proposals(uuid, text),
                          public.decide_capability_proposal(uuid, text, uuid, public.report_status, text),
                          public.staff_capabilities(uuid, text, uuid),
                          public.check_capability(uuid, text, uuid, text, text, text),
                          public.withdraw_capability_check(uuid, text, uuid, text, text) to atlas_app;
