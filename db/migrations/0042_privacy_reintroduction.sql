-- D-068 safeguards (owner, 2026-11-15): a nomination, an import or any other path may not bring back a business removed
-- for privacy reasons without an admin's documented review. One gate, at the moments a listing becomes or stays public:
-- its publication or restore (change_listing_status), the rename of a published listing (rename_listing) and the
-- approval of a correction, an owner's edit or a detail's erasure that changes a published listing's name or website
-- (decide_report; the value checked is the one the decision applies). Drafts made by a nomination (decide_nomination) or
-- an import (import_apply, a row the editor called "a different business") stay private until that gate. A merge needs
-- none: it changes neither the kept listing's name, website nor status, and 0038 refuses a removed listing on either side.
-- - A plausible match: a listing whose privacy removal stands (privacy_lock = 'removed', 0038), other than the listing
--   itself, with the same normalized name (business_name_key: case, accents, punctuation and legal forms aside), the same
--   website host, or a stored point within 25 m. Narrow on purpose: a town, a postal code or a street alone is never a
--   match, so a lawful new business is not blocked; the same building is (address reuse), and an admin may clear it.
-- - Cleared: an admin records, per listing and per removed listing, a reason of 20 to 1000 characters that names no
--   value erased from either (privacy_clearances; audit `privacy.cleared`, ids and the reason). A clearance covers the
--   reasons the listing matched for when it was given (name, website, location): a later rename or website that adds a
--   reason needs a new review. A clearance never republishes the removed listing, and never lifts erasures: a listing
--   whose name, description, website or contact holds a value erased from a matching removed listing is refused
--   ('privacy_erased') whatever was cleared, and so is the approval of a correction or owner's edit that would put one
--   there on a published listing. A detail erased later leaves no copy in a clearance's reason (as 0038's reviews).
-- - Evidence: editors learn only that an admin review is needed (listing_privacy_flag); admins see the matching
--   removed listings and why (listing_privacy_matches). Neither is public or reachable by an owner.
-- - Races: every gated path and the approval of a whole-listing removal take one transaction-level advisory lock before
--   any row lock, so a publication and a removal are decided one after the other, never in a deadlock.
-- - Not covered: a listing already public when a removal is approved stays public until an editor acts on it (the gate
--   runs at the moments above, not over every published listing). A change to a public listing is judged by what it
--   applies (privacy_check_change), never by what the listing already shows, so fixing or erasing a detail is never
--   refused because of another.
-- - Clearing a prospective match: a rename or correction of a published listing refused with 'privacy_match' is cleared
--   on the listing as it would be: suppress it, rename or correct it, have an admin clear it, then restore it (the
--   restore passes the gate). A clearance concerns the pair of listings, not one removal request.
-- The functions of 0038 (change_listing_status, decide_report) and 0030 (rename_listing) keep their bodies, renamed
-- with their migration's number; same-named wrappers add the gate.
--
-- Rollback, in a new migration: drop the three wrappers and rename the three functions back (granting them to atlas_app
-- again); drop privacy_gate, privacy_matches, listing_privacy_flag, listing_privacy_matches, clear_privacy_match and
-- privacy_clearances with its policies and grants. Recorded clearances are lost.

create table public.privacy_clearances (
  id uuid primary key default gen_random_uuid(),
  subject_shop uuid not null references public.shops (id) on delete cascade,
  removed_shop uuid not null references public.shops (id) on delete cascade,
  reviewed_by uuid not null,
  reviewed_at timestamptz not null default now(),
  reason text not null check (char_length(reason) between 20 and 1000),
  reasons text[] not null check (reasons <@ array['name', 'website', 'location'] and cardinality(reasons) > 0),
  unique (subject_shop, removed_shop)
);
alter table public.privacy_clearances enable row level security;
create policy "report reviewer keeps privacy clearances" on public.privacy_clearances for all to report_reviewer
  using (true) with check (true);
grant select, insert, update (reason, reasons, reviewed_by, reviewed_at) on public.privacy_clearances to report_reviewer;

-- The standing privacy removals a listing (with these name and website values) plausibly re-creates, cleared or not.
create function public.privacy_matches(subject uuid, subject_name text, subject_website text)
returns table (removed uuid, reasons text[], cleared boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, x.reasons,
         exists (select from public.privacy_clearances c
                 where c.subject_shop = subject and c.removed_shop = s.id and x.reasons <@ c.reasons)
  from (select distinct p.shop_id from public.privacy_removals p) r
  join public.shops s on s.id = r.shop_id
  left join public.shops t on t.id = subject
  cross join lateral (select array_remove(array[
    case when public.business_name_key(subject_name) <> ''
              and public.business_name_key(s.name) = public.business_name_key(subject_name) then 'name' end,
    case when public.business_host(subject_website) is not null
              and public.business_host(s.website) = public.business_host(subject_website) then 'website' end,
    case when t.location is not null and s.location is not null and extensions.st_dwithin(t.location, s.location, 25)
         then 'location' end], null) as reasons) x
  where s.id <> subject and cardinality(x.reasons) > 0 and public.privacy_lock(s.id) = 'removed'
$$;

-- The check: 'privacy_erased' when a public text of the listing (with these name and website values, and `extra`, a
-- value about to be applied) holds a value erased from a matching removed listing, 'privacy_match' when a match has no
-- admin clearance for its reasons, null when it may go (or stay) public.
create function public.privacy_check(subject uuid, subject_name text, subject_website text, extra text default null)
returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  texts text[];
begin
  select array[subject_name, subject_website, s.description, s.public_email, s.public_phone, extra] into texts
  from public.shops s where s.id = subject;
  if exists (
    select from public.privacy_matches(subject, subject_name, subject_website) m
    where exists (select from unnest(texts) v
                  where v is not null and public.is_erased(m.removed, v))) then
    return 'privacy_erased';
  end if;
  if exists (select from public.privacy_matches(subject, subject_name, subject_website) m where not m.cleared) then
    return 'privacy_match';
  end if;
  return null;
end
$$;

-- The gate: the check under the lock that serializes it with removal approvals (the callers take it first, before any
-- row lock; taking it again in the same transaction is free).
create function public.privacy_gate(subject uuid, subject_name text, subject_website text, extra text default null)
returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.privacy_gate'));
  return public.privacy_check(subject, subject_name, subject_website, extra);
end
$$;

-- The check for a change to a listing that is already public (a rename, a correction, an owner's edit, an erasure's
-- replacement): with the name and website it will have, the values the change applies (`applied`) must hold no value
-- erased from a matching removed listing ('privacy_erased'), and a match needs an admin's clearance for its reasons
-- ('privacy_match'). The caller holds the gate's lock.
create function public.privacy_check_change(subject uuid, subject_name text, subject_website text, applied text[])
returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (
    select from public.privacy_matches(subject, subject_name, subject_website) m
    where exists (select from unnest(applied) v where v is not null and public.is_erased(m.removed, v))) then
    return 'privacy_erased';
  end if;
  if exists (select from public.privacy_matches(subject, subject_name, subject_website) m where not m.cleared) then
    return 'privacy_match';
  end if;
  return null;
end
$$;

-- Staff: whether a listing waits for an admin's privacy review (nothing about the removed listing itself).
create function public.listing_privacy_flag(actor uuid, session_token text, listing uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return (select public.privacy_check(s.id, s.name, s.website) is not null from public.shops s where s.id = listing);
end
$$;

-- Admins only: the removed listings a listing plausibly re-creates, why, and whether each is cleared.
create function public.listing_privacy_matches(actor uuid, session_token text, listing uuid)
returns table (removed uuid, name text, slug text, reasons text[], cleared boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_admin(actor, session_token);
  return query
    select m.removed, r.name, r.slug, m.reasons, m.cleared
    from public.shops s
    cross join lateral public.privacy_matches(listing, s.name, s.website) m
    join public.shops r on r.id = m.removed
    where s.id = listing
    order by r.name, m.removed;
end
$$;

-- Admins only: records the documented review that `listing` is not the removed business (a different legal entity at
-- the same address, a successor, a namesake). 22023 'reason' for a reason out of bounds, 'names_detail' for one that
-- names an erased value, 'no_match' when there is nothing to clear.
create function public.clear_privacy_match(actor uuid, session_token text, listing uuid, removed uuid, reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  why text := trim(coalesce(reason, ''));
  subject_name text;
  subject_website text;
  matched text[];
begin
  perform public.check_admin(actor, session_token);
  if char_length(why) not between 20 and 1000 then
    raise exception 'reason' using errcode = '22023';
  end if;
  if public.is_erased(removed, why) or public.is_erased(listing, why) then
    raise exception 'names_detail' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('public.privacy_gate'));
  select s.name, s.website into subject_name, subject_website from public.shops s where s.id = listing;
  select m.reasons into matched from public.privacy_matches(listing, subject_name, subject_website) m
  where m.removed = clear_privacy_match.removed;
  if matched is null then
    raise exception 'no_match' using errcode = '22023';
  end if;
  -- A new review of the same pair (its reasons grew) replaces the earlier one.
  insert into public.privacy_clearances (subject_shop, removed_shop, reviewed_by, reason, reasons)
  values (listing, removed, actor, why, matched)
  on conflict (subject_shop, removed_shop)
  do update set reviewed_by = excluded.reviewed_by, reviewed_at = now(), reason = excluded.reason,
                reasons = excluded.reasons;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'privacy.cleared', jsonb_build_object('shop', listing, 'removed', removed, 'reason', why));
end
$$;

-- Publication and restore (0038's wrapper, renamed): the gate before a listing goes public.
alter function public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  rename to change_listing_status_0038;
revoke execute on function
  public.change_listing_status_0038(uuid, text, uuid, public.listing_status, public.listing_status, text)
  from atlas_app;
create function public.change_listing_status(actor uuid, session_token text, shop uuid,
                                             seen public.listing_status, target public.listing_status,
                                             reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  subject_name text;
  subject_website text;
  gate text;
begin
  perform public.check_listing_staff(actor, session_token);
  if target = 'published' then
    perform pg_advisory_xact_lock(hashtext('public.privacy_gate'));
    select s.name, s.website into subject_name, subject_website from public.shops s where s.id = shop for update;
    gate := public.privacy_gate(shop, subject_name, subject_website);
    if gate is not null then
      insert into public.audit_events (actor, action, details)
      values (actor::text, 'listing.publication_held', jsonb_build_object('shop', shop, 'gate', gate));
      return gate;
    end if;
  end if;
  return public.change_listing_status_0038(actor, session_token, shop, seen, target, reason);
end
$$;

-- The rename of a published listing (0030's, renamed): the gate with the new name.
alter function public.rename_listing(uuid, text, uuid, text, text, text) rename to rename_listing_0030;
revoke execute on function public.rename_listing_0030(uuid, text, uuid, text, text, text) from atlas_app;
create function public.rename_listing(actor uuid, session_token text, shop uuid, seen_slug text, new_name text,
                                      reason text)
returns table (outcome text, slug text)
language plpgsql security definer set search_path = '' as $$
declare
  status public.listing_status;
  current_slug text;
  subject_website text;
  gate text;
begin
  perform public.check_listing_staff(actor, session_token);
  perform pg_advisory_xact_lock(hashtext('public.privacy_gate'));
  select s.listing_status, s.slug, s.website into status, current_slug, subject_website
  from public.shops s where s.id = shop for update;
  if status = 'published' then
    gate := public.privacy_check_change(shop, trim(coalesce(new_name, '')), subject_website,
                                        array[trim(coalesce(new_name, ''))]);
    if gate is not null then
      return query select gate, current_slug;
      return;
    end if;
  end if;
  return query select * from public.rename_listing_0030(actor, session_token, shop, seen_slug, new_name, reason);
end
$$;

-- Report decisions (0038's wrapper, renamed). Approving a correction or an owner's edit (the report's suggested value)
-- or a detail's erasure (the editor's replacement) on a published listing: a new name or website passes the gate; a new
-- description, email or phone may not hold a value erased from a matching removed listing. A whole-listing removal is
-- approved under the gate's lock. The lock comes before any row lock. A decided report goes on to 0038, which answers
-- 'conflict'. After the decision, a detail erased now leaves no copy in a clearance's reason.
alter function public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text, boolean)
  rename to decide_report_0038;
revoke execute on function public.decide_report_0038(uuid, text, uuid, public.report_status, text, text, text, text,
                                                     boolean) from atlas_app;
create function public.decide_report(actor uuid, session_token text, report uuid,
                                     decision public.report_status, reason text, note text,
                                     replacement text default null, erase text default null,
                                     coarsen boolean default false)
returns table (outcome text, shop uuid, changed boolean)
language plpgsql security definer set search_path = '' as $$
declare
  r_kind public.report_kind;
  r_field public.report_field;
  r_value text;
  r_shop uuid;
  r_status public.report_status;
  r_owner uuid;
  status public.listing_status;
  subject_name text;
  subject_website text;
  value text;
  other_value text;
  gate text;
begin
  perform public.check_listing_staff(actor, session_token);
  -- Every decision takes the gate's lock first, then the report, then the listing: a rejection that restores (0027) and
  -- an approval of the same report never wait on each other in opposite orders.
  -- ponytail: one lock for every report decision; per-listing locks if decisions ever queue.
  perform pg_advisory_xact_lock(hashtext('public.privacy_gate'));
  select x.kind, x.field, x.suggested_value, x.shop_id, x.status, x.owner_id
    into r_kind, r_field, r_value, r_shop, r_status, r_owner
  from public.reports x where x.id = report for update;
  if found and decision = 'approved' and r_status = 'pending'
     and r_field in ('name', 'website', 'description', 'public_email', 'public_phone')
     and (r_kind = 'correction' or r_kind = 'removal_privacy') then
    -- The value the decision applies: a correction's (an owner's edit's) suggested value, an erasure's replacement.
    value := case when r_kind = 'correction' then r_value else nullif(trim(replacement), '') end;
    -- An owner's email or phone is applied with their other pending contact proposal (0027): both are checked.
    if r_kind = 'correction' and r_owner is not null and r_field in ('public_email', 'public_phone') then
      select x.suggested_value into other_value from public.reports x
      where x.shop_id = r_shop and x.owner_id = r_owner and x.status = 'pending'
        and x.field = case r_field when 'public_email' then 'public_phone'::public.report_field
                                   else 'public_email'::public.report_field end
      limit 1;
    end if;
    select s.listing_status, s.name, s.website into status, subject_name, subject_website
    from public.shops s where s.id = r_shop for update;
    if status = 'published' then
      gate := case r_field
                when 'name' then public.privacy_check_change(r_shop, value, subject_website, array[value])
                when 'website' then public.privacy_check_change(r_shop, subject_name, value, array[value])
                else nullif(public.privacy_check_change(r_shop, subject_name, subject_website,
                                                        array[value, other_value]), 'privacy_match') end;
      if gate is not null then
        return query select gate, r_shop, false;
        return;
      end if;
    end if;
  end if;
  return query select * from public.decide_report_0038(actor, session_token, report, decision, reason, note,
                                                       replacement, erase, coarsen);
  if r_kind = 'removal_privacy' and r_field is not null then
    update public.privacy_clearances c
    set reason = 'Reason removed: it named a detail erased later on request.'
    where r_shop in (c.subject_shop, c.removed_shop) and public.is_erased(r_shop, c.reason);
    update public.audit_events a
    set details = jsonb_set(a.details, '{reason}',
                            to_jsonb('Reason removed: it named a detail erased later on request.'::text))
    where a.details ? 'removed' and r_shop::text in (a.details ->> 'shop', a.details ->> 'removed')
      and public.is_erased(r_shop, a.details ->> 'reason');
  end if;
end
$$;

-- Owners: the gate's functions run as report_reviewer, which already decides reports and keeps privacy removals; each
-- wrapper is owned by its function's owner (0038).
grant select (id, name, slug, website, location, description, public_email, public_phone, listing_status)
  on public.shops to report_reviewer;
grant execute on function public.business_name_key(text), public.business_host(text), public.fold_text(text)
  to report_reviewer;
grant usage on schema extensions to report_reviewer; -- st_dwithin, and unaccent in fold_text
-- The status and rename wrappers read the website they pass to the gate.
grant select (website) on public.shops to listing_publisher, listing_curator;
grant create on schema public to report_reviewer;
alter function public.privacy_matches(uuid, text, text) owner to report_reviewer;
alter function public.privacy_check(uuid, text, text, text) owner to report_reviewer;
alter function public.privacy_gate(uuid, text, text, text) owner to report_reviewer;
alter function public.privacy_check_change(uuid, text, text, text[]) owner to report_reviewer;
alter function public.listing_privacy_flag(uuid, text, uuid) owner to report_reviewer;
alter function public.listing_privacy_matches(uuid, text, uuid) owner to report_reviewer;
alter function public.clear_privacy_match(uuid, text, uuid, uuid, text) owner to report_reviewer;
revoke create on schema public from report_reviewer;
grant create on schema public to listing_publisher, listing_curator, report_reviewer;
alter function public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  owner to listing_publisher;
alter function public.rename_listing(uuid, text, uuid, text, text, text) owner to listing_curator;
alter function public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text, boolean)
  owner to report_reviewer;
revoke create on schema public from listing_publisher, listing_curator, report_reviewer;
-- decide_report_0027 and 0021's hiding call the status change by name, as report_reviewer (0038 granted it so): the
-- wrapper now, never the ungated function.
grant execute on function
  public.change_listing_status(uuid, text, uuid, public.listing_status, public.listing_status, text)
  to report_reviewer;
revoke execute on function
  public.change_listing_status_0038(uuid, text, uuid, public.listing_status, public.listing_status, text)
  from report_reviewer;
revoke execute on function public.privacy_matches(uuid, text, text), public.privacy_check(uuid, text, text, text),
  public.privacy_gate(uuid, text, text, text), public.privacy_check_change(uuid, text, text, text[]),
  public.listing_privacy_flag(uuid, text, uuid), public.listing_privacy_matches(uuid, text, uuid),
  public.clear_privacy_match(uuid, text, uuid, uuid, text) from public;
-- The wrappers call the gate as their owner; the old functions they wrap keep their owners.
grant execute on function public.privacy_gate(uuid, text, text, text) to listing_publisher, listing_curator;
grant execute on function public.privacy_check_change(uuid, text, text, text[]) to listing_curator;
grant execute on function public.listing_privacy_flag(uuid, text, uuid), public.listing_privacy_matches(uuid, text, uuid),
  public.clear_privacy_match(uuid, text, uuid, uuid, text), public.change_listing_status(uuid, text, uuid,
  public.listing_status, public.listing_status, text), public.rename_listing(uuid, text, uuid, text, text, text),
  public.decide_report(uuid, text, uuid, public.report_status, text, text, text, text, boolean) to atlas_app;
