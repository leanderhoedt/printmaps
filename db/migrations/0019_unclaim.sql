-- Ticket 49 (FR-028, FR-025, FR-051; docs/05): an owner steps back from a listing, and an editor ends an ownership in a
-- dispute, each with an audit trail. Ending an ownership removes the account's membership (the membership trigger
-- audits it, with the actor), marks its approved claim ended, and, when no owner is left, takes the "Owner claimed"
-- label off the profile. A transfer is ticket 39's override (approving a competing claim); nothing here grants one.
--
-- Both run as claim_reviewer, which already grants and ends memberships (0014): unclaim_shop after the owner's session
-- and membership check, end_ownership after check_listing_staff and with a reason. staff_owners lists a listing's
-- owners for the editor. release_membership is their shared step and no login role may run it.
--
-- Rollback: drop the four functions and the new policy, and revoke claim_reviewer's execute on check_shop_owner, in a
-- new migration. Ended ownerships stay ended; the audit log keeps each.

create policy "claim reviewer marks listings unclaimed" on public.shops for update to claim_reviewer
  using (true) with check (claim_status = 'unclaimed' and claimed_at is null);
grant execute on function public.check_shop_owner(uuid, text, uuid) to claim_reviewer;

-- Ends one account's ownership of a listing; false when it held none. The audit's actor is `by`.
create function public.release_membership(listing uuid, owner uuid, by text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.actor', by, true); -- the membership trigger's audit names who ended it
  delete from public.shop_memberships m where m.shop_id = listing and m.user_id = owner;
  if not found then
    return false;
  end if;
  update public.claims c set ended_at = now()
  where c.shop_id = listing and c.user_id = owner and c.status = 'approved' and c.ended_at is null;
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
  perform public.release_membership(listing, actor, actor::text);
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
  perform 1 from public.shops s where s.id = listing for update; -- one ownership change per listing at a time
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

grant create on schema public to claim_reviewer;
alter function public.release_membership(uuid, uuid, text) owner to claim_reviewer;
alter function public.unclaim_shop(uuid, text, uuid) owner to claim_reviewer;
alter function public.staff_owners(uuid, text, uuid) owner to claim_reviewer;
alter function public.end_ownership(uuid, text, uuid, uuid, text) owner to claim_reviewer;
revoke create on schema public from claim_reviewer;
revoke execute on function public.release_membership(uuid, uuid, text) from public;
grant execute on function
  public.unclaim_shop(uuid, text, uuid),
  public.staff_owners(uuid, text, uuid),
  public.end_ownership(uuid, text, uuid, uuid, text)
  to atlas_app;
