-- Ticket 39 (FR-025, FR-029, FR-024; spec §6 owner verification; TEST-SEAMS S3): editors decide claims. The queue
-- shows each claim's signals, the listing's current owner and the other claims on it. An approval makes the claimant
-- the listing's one owner (a membership, audited by its trigger) and the profile says "Owner claimed · since {date}";
-- a rejection records its reason, which the claimant is told, and an optional internal note, which nobody outside the
-- admin pages ever sees. A signal such as an address at the shop's domain never decides anything: only an editor does.
--
-- Hijack prevention: a listing has at most one owner. Approving a claim on a listing that already has one is refused
-- ('needs_override') unless the editor gives an override reason; then the previous membership ends and the new one
-- starts, both audited. So two competing claims can never both be approved without an explicit editor resolution.
--
-- As in migrations 0009, 0012 and 0013, atlas_app writes none of this. The functions run as their own NOLOGIN owner,
-- claim_reviewer, after check_listing_staff (the editor or admin role and a live, stepped-up session), and decide only
-- a claim still pending, so two editors cannot both decide it; the decision and its audit events share a transaction.
--
-- Rollback: drop the two staff functions, restore own_claim as migration 0013 made it, drop the columns, the constraint,
-- and the policies and grants below, then the role, in a new migration. Memberships granted through them stay until
-- revoked; the audit log records each decision and each membership change.
do $$
begin
  if not exists (select from pg_roles where rolname = 'claim_reviewer') then
    create role claim_reviewer nologin noinherit;
  end if;
end
$$;
-- The migration role must be able to own, replace and drop what this role owns (Neon: no superuser).
grant claim_reviewer to current_user;

alter table public.claims
  add column decided_at timestamptz,
  add column decided_by uuid,
  add column decision_reason text,
  add column internal_note text check (char_length(internal_note) <= 2000),
  add column override_reason text,
  -- An approved claim whose ownership a later override ended: its claimant no longer manages the listing.
  add column ended_at timestamptz,
  add constraint claims_decision check (
    (status = 'pending') = (decided_at is null)
    and (status = 'pending' or (decided_by is not null and decision_reason is not null))
    and (override_reason is null or status = 'approved')
    and (ended_at is null or status = 'approved')
  );

create policy "claim reviewer reads claims" on public.claims for select to claim_reviewer using (true);
create policy "claim reviewer decides claims" on public.claims for update to claim_reviewer using (true) with check (true);
grant select (id, shop_id, user_id, status, role, domain_email, callback, other_evidence, notes, created_at,
              decided_at, decision_reason, internal_note, override_reason, ended_at),
      update (status, decided_at, decided_by, decision_reason, internal_note, override_reason, ended_at)
  on public.claims to claim_reviewer;
create policy "claim reviewer reads listings" on public.shops for select to claim_reviewer using (true);
create policy "claim reviewer marks listings claimed" on public.shops for update to claim_reviewer
  using (true) with check (claim_status = 'approved');
grant select (id, slug, name, place_id, claim_status, claimed_at, public_phone, contact_permission_on, contact_source),
      update (claim_status, claimed_at, updated_at)
  on public.shops to claim_reviewer;
create policy "claim reviewer reads places" on public.places for select to claim_reviewer using (true);
grant select (id, name_en) on public.places to claim_reviewer;
create policy "claim reviewer reads owners" on public.shop_memberships for select to claim_reviewer using (true);
create policy "claim reviewer grants owners" on public.shop_memberships for insert to claim_reviewer with check (true);
create policy "claim reviewer ends owners" on public.shop_memberships for delete to claim_reviewer using (true);
grant select (shop_id, user_id, granted_at), insert (shop_id, user_id, granted_by), delete
  on public.shop_memberships to claim_reviewer;
grant usage on schema auth to claim_reviewer;
create policy "claim reviewer reads claimants" on auth."user" for select to claim_reviewer using (true);
grant select (id, email) on auth."user" to claim_reviewer;
-- Its own audit events, and the membership trigger's (audit_change, invoker's rights).
create policy "claim reviewer audits decisions" on public.audit_events for insert to claim_reviewer with check (true);
grant insert (actor, action, subject_user, details) on public.audit_events to claim_reviewer;
grant execute on function public.check_listing_staff(uuid, text), public.listing_reason(text) to claim_reviewer;

-- The queue: every pending claim, oldest first, then the 50 latest decisions, newest first, with the claimant's
-- address (staff contact both parties of a competing claim), the listing's current owners and how many other claims on
-- it are pending.
create function public.staff_claims(actor uuid, session_token text)
returns table (id uuid, status public.claim_request_status, shop_id uuid, shop_name text, shop_slug text, place text,
               claimant text, role public.claim_role, domain_email boolean, callback boolean, other_evidence boolean,
               notes text, public_phone text, created_at timestamptz, decided_at timestamptz, decision_reason text,
               internal_note text, override_reason text, ended_at timestamptz, owners text[], competing integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select c.id, c.status, c.shop_id, s.name, s.slug, p.name_en, u.email, c.role, c.domain_email, c.callback,
           c.other_evidence, c.notes,
           case when s.contact_permission_on is not null and s.contact_source is not null then s.public_phone end,
           c.created_at, c.decided_at, c.decision_reason, c.internal_note, c.override_reason, c.ended_at,
           array(select o.email from public.shop_memberships m join auth."user" o on o.id = m.user_id
                 where m.shop_id = c.shop_id order by m.granted_at),
           (select count(*)::integer from public.claims x
            where x.shop_id = c.shop_id and x.id <> c.id and x.status = 'pending')
    from public.claims c
    join public.shops s on s.id = c.shop_id
    join public.places p on p.id = s.place_id
    join auth."user" u on u.id = c.user_id
    where c.status = 'pending'
       or c.id in (select d.id from public.claims d where d.status <> 'pending'
                   order by d.decided_at desc, d.id limit 50)
    order by c.status <> 'pending', case when c.status = 'pending' then c.created_at end, c.decided_at desc, c.id;
end
$$;

-- Approves or rejects a pending claim with a reason (3–500 characters) and an optional internal note (at most 2000).
-- An approval on a listing that already has an owner needs an override reason (3–500): the previous membership ends,
-- and that owner's approved claim is marked ended. Returns 'done' with the claimant's address, the addresses of the
-- owners an override ended, and the listing's name and slug, for the mails and the cache; 'needs_override'; or
-- 'conflict' when the claim is no longer pending. Raises 22023 for another decision or out of bounds, and 42501 for a
-- claim of the deciding editor's own account.
create function public.decide_claim(actor uuid, session_token text, claim uuid, decision public.claim_request_status,
                                    reason text, note text, override text)
returns table (outcome text, notify text, ended text[], shop uuid, shop_name text, shop_slug text)
language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  memo text := nullif(trim(note), '');
  overriding text := nullif(trim(override), '');
  claimed record;
  listing record;
  owned boolean;
  previous uuid[] := '{}';
begin
  perform public.check_listing_staff(actor, session_token);
  if decision is null or decision not in ('approved', 'rejected') or char_length(memo) > 2000
     or (overriding is not null and (decision <> 'approved' or char_length(overriding) not between 3 and 500)) then
    raise exception 'decision' using errcode = '22023';
  end if;
  select c.shop_id, c.user_id into claimed
  from public.claims c where c.id = claim and c.status = 'pending' for update;
  if not found then
    return query select 'conflict', null::text, null::text[], null::uuid, null::text, null::text;
    return;
  end if;
  if claimed.user_id = actor then
    raise exception 'own claim' using errcode = '42501'; -- nobody decides their own claim (FR-025)
  end if;
  -- One decision per listing at a time: the owner check below cannot race another approval.
  select s.id, s.name, s.slug into listing from public.shops s where s.id = claimed.shop_id for update;
  owned := exists (select from public.shop_memberships m where m.shop_id = listing.id);
  if decision = 'approved' then
    if owned and overriding is null then
      return query select 'needs_override', null::text, null::text[], listing.id, listing.name, listing.slug;
      return;
    end if;
    perform set_config('app.actor', actor::text, true); -- the membership trigger's audit names the editor
    with gone as (delete from public.shop_memberships m where m.shop_id = listing.id returning m.user_id)
    select coalesce(array_agg(gone.user_id), '{}') into previous from gone;
    update public.claims c set ended_at = now()
    where c.shop_id = listing.id and c.status = 'approved' and c.ended_at is null and c.user_id = any(previous);
    insert into public.shop_memberships (shop_id, user_id, granted_by)
    values (listing.id, claimed.user_id, actor::text);
    update public.shops s set claim_status = 'approved', claimed_at = current_date, updated_at = now()
    where s.id = listing.id;
  end if;
  update public.claims c
  set status = decision, decided_at = now(), decided_by = actor, decision_reason = why, internal_note = memo,
      override_reason = case when decision = 'approved' and owned then overriding end
  where c.id = claim;
  insert into public.audit_events (actor, action, subject_user, details)
  values (actor::text, 'claim.' || decision::text, claimed.user_id,
          jsonb_build_object('claim', claim, 'shop', listing.id, 'reason', why,
                             'override', case when owned and decision = 'approved' then overriding end,
                             'ended', to_jsonb(previous), 'noted', memo is not null));
  return query
    select 'done', u.email,
           array(select o.email from auth."user" o where o.id = any(previous) order by o.email),
           listing.id, listing.name, listing.slug
    from auth."user" u where u.id = claimed.user_id;
end
$$;

grant create on schema public to claim_reviewer;
alter function public.staff_claims(uuid, text) owner to claim_reviewer;
alter function public.decide_claim(uuid, text, uuid, public.claim_request_status, text, text, text)
  owner to claim_reviewer;
revoke create on schema public from claim_reviewer;
grant execute on function
  public.staff_claims(uuid, text),
  public.decide_claim(uuid, text, uuid, public.claim_request_status, text, text, text)
  to atlas_app;

-- The claimant's page shows the decision, its reason and whether a later override ended the ownership; never the
-- internal note or the override's reason.
grant select (decided_at, decision_reason, ended_at) on public.claims to claim_requester;
drop function public.own_claim(uuid, text, uuid);
create function public.own_claim(actor uuid, session_token text, claim uuid)
returns table (id uuid, status public.claim_request_status, shop_slug text, role public.claim_role,
               created_at timestamptz, decided_at timestamptz, decision_reason text, ended_at timestamptz,
               competing boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_account_session(actor, session_token);
  return query
    select c.id, c.status, s.slug, c.role, c.created_at, c.decided_at, c.decision_reason, c.ended_at,
           c.status = 'pending' and exists (
             select from public.claims o
             where o.shop_id = c.shop_id and o.user_id <> c.user_id and o.status = 'pending'
           )
    from public.claims c join public.shops s on s.id = c.shop_id
    where c.id = claim and c.user_id = actor;
end
$$;
grant create on schema public to claim_requester;
alter function public.own_claim(uuid, text, uuid) owner to claim_requester;
revoke create on schema public from claim_requester;
grant execute on function public.own_claim(uuid, text, uuid) to atlas_app;
