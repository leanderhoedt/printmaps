-- Ticket 49 (FR-028, FR-025, FR-051; docs/05): an owner steps back from a listing, and an editor ends an ownership in a
-- dispute, each with an audit trail. Ending an ownership removes the account's membership (the membership trigger
-- audits it, with the actor), marks its approved claim ended, and, when no owner is left, takes the "Owner claimed"
-- label off the profile. An editor may instead transfer the ownership to another account (by its address), with the
-- same reason. An owner may also ask for the listing's removal: a problem report marked as theirs, in the reports queue
-- (ticket 38; ticket 47 adds the removal and privacy type).
--
-- They run as claim_reviewer, which already grants and ends memberships (0014): unclaim_shop after the owner's session
-- and membership check, end_ownership and transfer_ownership after check_listing_staff and with a reason. staff_owners
-- lists a listing's owners for the editor. release_membership is their shared step, one listing at a time, and no
-- login role may run it. request_removal runs as owner_editor (0018), after the owner's check.
--
-- Rollback: drop the six functions and the three new policies, revoke claim_reviewer's execute on check_shop_owner and
-- its reports columns, and owner_editor's insert on reports.details; recreate owner_shops as in 0018; and restore reports_owner_kind as in 0018 (after deleting owners' problem
-- reports), in a new migration. Ended and transferred ownerships stay as they are; the audit log keeps each.

create policy "claim reviewer marks listings unclaimed" on public.shops for update to claim_reviewer
  using (true) with check (claim_status = 'unclaimed' and claimed_at is null);
-- An ended ownership closes its account's waiting proposals for the listing (ticket 48), so none can apply later.
create policy "claim reviewer closes proposals" on public.reports for select to claim_reviewer
  using (owner_id is not null);
create policy "claim reviewer rejects proposals" on public.reports for update to claim_reviewer
  using (owner_id is not null and status = 'pending') with check (owner_id is not null and status = 'rejected');
grant select (id, shop_id, owner_id, status), update (status, decided_at, decided_by, decision_reason)
  on public.reports to claim_reviewer;
grant execute on function public.check_shop_owner(uuid, text, uuid) to claim_reviewer;

-- Ends one account's ownership of a listing; false when it held none. The audit's actor is `by`. The listing is locked
-- first, so two releases (two owners stepping back, or a step back and an editor's decision) never both miss the other.
create function public.release_membership(listing uuid, owner uuid, by text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.shops s where s.id = listing for update;
  perform set_config('app.actor', by, true); -- the membership trigger's audit names who ended it
  delete from public.shop_memberships m where m.shop_id = listing and m.user_id = owner;
  if not found then
    return false;
  end if;
  update public.claims c set ended_at = now()
  where c.shop_id = listing and c.user_id = owner and c.status = 'approved' and c.ended_at is null;
  update public.reports r set status = 'rejected', decided_at = now(), decided_by = by::uuid,
                              decision_reason = 'The ownership ended'
  where r.shop_id = listing and r.owner_id = owner and r.status = 'pending';
  if not exists (select from public.shop_memberships m where m.shop_id = listing) then
    update public.shops s set claim_status = 'unclaimed', claimed_at = null, updated_at = now()
    where s.id = listing;
  end if;
  return true;
end
$$;

-- The owner steps back from their listing. Returns whether the listing is unclaimed now.
create function public.unclaim_shop(actor uuid, session_token text, listing uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_shop_owner(actor, session_token, listing);
  if not public.release_membership(listing, actor, actor::text) then
    raise exception 'not allowed' using errcode = '42501'; -- an editor's change came first
  end if;
  insert into public.audit_events (actor, action, subject_user, details)
  values (actor::text, 'claim.unclaimed', actor, jsonb_build_object('shop', listing));
  return not exists (select from public.shop_memberships m where m.shop_id = listing);
end
$$;

-- A listing's owners, for staff: the account, its address (for the notice) and since when.
create function public.staff_owners(actor uuid, session_token text, listing uuid)
returns table (user_id uuid, email text, granted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select m.user_id, u.email, m.granted_at
    from public.shop_memberships m join auth."user" u on u.id = m.user_id
    where m.shop_id = listing
    order by m.granted_at, m.user_id;
end
$$;

-- An editor ends an ownership in a dispute, with a reason (3 to 500 characters, 22023 otherwise). Returns 'done' with
-- the former owner's address and the listing's name and slug, for the notice; 'conflict' when the account no longer
-- owns the listing.
create function public.end_ownership(actor uuid, session_token text, listing uuid, owner uuid, reason text)
returns table (outcome text, email text, shop_name text, shop_slug text)
language plpgsql security definer set search_path = '' as $$
declare
  why text;
begin
  perform public.check_listing_staff(actor, session_token);
  why := public.listing_reason(reason);
  if not public.release_membership(listing, owner, actor::text) then
    return query select 'conflict', null::text, null::text, null::text;
    return;
  end if;
  insert into public.audit_events (actor, action, subject_user, details)
  values (actor::text, 'claim.ownership_ended', owner, jsonb_build_object('shop', listing, 'reason', why));
  return query
    select 'done', u.email, s.name, s.slug
    from auth."user" u, public.shops s where u.id = owner and s.id = listing;
end
$$;

-- An editor transfers an ownership to another account, found by its address, with a reason. Returns 'done' with both
-- addresses and the listing, for the notices; 'no_account' when no account uses that address; 'conflict' when the
-- first account no longer owns the listing. Raises 22023 for a missing reason or the same account.
create function public.transfer_ownership(actor uuid, session_token text, listing uuid, owner uuid, successor text,
                                          reason text)
returns table (outcome text, email text, successor_email text, shop_name text, shop_slug text)
language plpgsql security definer set search_path = '' as $$
declare
  why text;
  heir uuid;
begin
  perform public.check_listing_staff(actor, session_token);
  why := public.listing_reason(reason);
  select u.id into heir from auth."user" u where lower(u.email) = lower(trim(successor));
  if heir is null then
    return query select 'no_account', null::text, null::text, null::text, null::text;
    return;
  end if;
  if heir = owner then
    raise exception 'same account' using errcode = '22023';
  end if;
  if not public.release_membership(listing, owner, actor::text) then
    return query select 'conflict', null::text, null::text, null::text, null::text;
    return;
  end if;
  insert into public.shop_memberships (shop_id, user_id, granted_by)
  values (listing, heir, actor::text) on conflict do nothing;
  update public.shops s set claim_status = 'approved', claimed_at = coalesce(s.claimed_at, current_date),
                            updated_at = now()
  where s.id = listing;
  insert into public.audit_events (actor, action, subject_user, details)
  values (actor::text, 'claim.ownership_transferred', owner,
          jsonb_build_object('shop', listing, 'reason', why, 'to', heir));
  return query
    select 'done', u.email, h.email, s.name, s.slug
    from auth."user" u, auth."user" h, public.shops s where u.id = owner and h.id = heir and s.id = listing;
end
$$;

-- An owner asks for their listing's removal: a problem report marked as theirs (3 to 1,000 characters of why, 22023
-- otherwise), for an editor to decide in the reports queue. Returns its id.
alter table public.reports drop constraint reports_owner_kind;
alter table public.reports add constraint reports_owner_kind
  check (owner_id is null or kind in ('correction', 'report_problem'));
grant insert (details) on public.reports to owner_editor;
create function public.request_removal(actor uuid, session_token text, listing uuid, why text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v text := nullif(trim(why), '');
  made uuid;
begin
  perform public.check_shop_owner(actor, session_token, listing);
  if v is null or char_length(v) not between 10 and 1000 then
    raise exception 'removal' using errcode = '22023';
  end if;
  insert into public.reports (shop_id, kind, details, owner_id)
  values (listing, 'report_problem', v, actor) returning reports.id into made;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'report.removal_requested', jsonb_build_object('report', made, 'shop', listing));
  return made;
end
$$;
-- 0018's owner_shops, counting only the waiting field proposals (a removal request has no field).
create or replace function public.owner_shops(actor uuid, session_token text)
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
                     where r.shop_id = s.id and r.owner_id = actor and r.status = 'pending'
                       and r.field is not null), '{}'::jsonb)
    from public.shops s
    join public.shop_memberships m on m.shop_id = s.id and m.user_id = actor
    order by s.name, s.id;
end
$$;

grant create on schema public to owner_editor;
alter function public.request_removal(uuid, text, uuid, text) owner to owner_editor;
revoke create on schema public from owner_editor;

grant create on schema public to claim_reviewer;
alter function public.release_membership(uuid, uuid, text) owner to claim_reviewer;
alter function public.unclaim_shop(uuid, text, uuid) owner to claim_reviewer;
alter function public.staff_owners(uuid, text, uuid) owner to claim_reviewer;
alter function public.end_ownership(uuid, text, uuid, uuid, text) owner to claim_reviewer;
alter function public.transfer_ownership(uuid, text, uuid, uuid, text, text) owner to claim_reviewer;
revoke create on schema public from claim_reviewer;
revoke execute on function public.release_membership(uuid, uuid, text) from public;
grant execute on function
  public.unclaim_shop(uuid, text, uuid),
  public.staff_owners(uuid, text, uuid),
  public.end_ownership(uuid, text, uuid, uuid, text),
  public.transfer_ownership(uuid, text, uuid, uuid, text, text),
  public.request_removal(uuid, text, uuid, text)
  to atlas_app;
