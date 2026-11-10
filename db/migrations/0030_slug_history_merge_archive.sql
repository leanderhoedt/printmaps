-- Ticket 31 (FR-019, FR-035; TEST-SEAMS S6 D16 and D20, S2 merge): old and duplicate addresses keep working safely.
-- - shop_slugs: the slugs a listing had before a rename. A slug belongs to one listing for ever, current or past: no
--   other listing may take it (triggers on both tables; the nomination approval of 0012 numbers on, as for a taken
--   slug), so an old link never leads to another shop.
-- - shops.merged_into: a duplicate merged into its canonical listing is archived and points at it. Never a chain: a
--   merge re-points what was merged into the duplicate, and the canonical listing must not itself be merged or closed.
-- - shops.archived_at: when a listing was closed or merged. Such a listing is never published again: suppressing it
--   (a privacy request) and restoring it returns it to closed, never to the public atlas.
-- - resolve_listing_slug(slug), for proxy.ts: 'published' (the profile); 'moved' with the slug to send a 308 to (a past
--   slug of a published listing; the slug of a merged duplicate once published, when its canonical listing is
--   published); 'gone' (the 410: a closed listing once published, or a merged one whose canonical listing has closed);
--   or nothing: the 404 of an unknown slug, for drafts, pending and suppressed listings (moderation and privacy), a
--   merged duplicate whose canonical listing is suppressed or not public yet, and anything never published (D-061).
-- - archive_listing, merge_listing and rename_listing: staff only (check_listing_staff, 0009), from the state the editor
--   saw, each with a reason and an audit event, as their own owner, listing_curator. Merging moves the duplicate's
--   capability rows the canonical listing lacks (provenance kept: the rows move whole) and its owners. Closing and
--   merging wait while a removal or privacy request about the listing is open (ticket 47), and merging while the
--   duplicate has pending claims or both have different owners: an editor decides those first (tickets 39, 49).
-- - change_listing_status (0009): archived → suppressed; a suppression the editor asked of a published listing also
--   hides one closed meanwhile (so ticket 47's removal decisions hide a closed listing too); a restore returns a
--   closed listing to closed.
-- - staff_listings lists closed listings too, with when they closed.
-- Rollback, in a new migration: restore 0009's change_listing_status and staff_listings, drop the three staff
-- functions, resolve_listing_slug, both triggers and their functions, the table, the two columns, and the two roles.

do $$
begin
  if not exists (select from pg_roles where rolname = 'listing_curator') then
    create role listing_curator nologin noinherit;
  end if;
  if not exists (select from pg_roles where rolname = 'slug_resolver') then
    create role slug_resolver nologin noinherit;
  end if;
end
$$;
grant listing_curator, slug_resolver to current_user;

create table public.shop_slugs (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  shop_id uuid not null references public.shops (id) on delete cascade,
  retired_at timestamptz not null default now()
);
create index shop_slugs_shop on public.shop_slugs (shop_id);
alter table public.shop_slugs enable row level security;

alter table public.shops add column merged_into uuid references public.shops (id),
                         add column archived_at timestamptz;
alter table public.shops add constraint shops_merged
  check (merged_into is null or (merged_into <> id and archived_at is not null));
update public.shops set archived_at = coalesce(status_changed_at, updated_at, now()) where listing_status = 'archived';

-- The resolver reads what decides a slug's answer, never a name, a point or a contact detail.
create policy "slug resolver reads listings" on public.shops for select to slug_resolver using (true);
grant select (id, slug, listing_status, catalogue_number, merged_into) on public.shops to slug_resolver;
create policy "slug resolver reads past slugs" on public.shop_slugs for select to slug_resolver using (true);
grant select on public.shop_slugs to slug_resolver;

-- A slug is one listing's for ever: a listing never takes another's past slug, nor a past slug another's current one.
create function public.keep_slug_unique() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.slug)); -- two transactions taking one slug at once wait for each other
  if exists (select from public.shop_slugs h where h.slug = new.slug and h.shop_id <> new.id) then
    raise exception 'slug taken' using errcode = '23505';
  end if;
  return new;
end
$$;
create trigger shops_slug_unique before insert or update of slug on public.shops
  for each row execute function public.keep_slug_unique();
create function public.keep_past_slug_unique() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.slug));
  if exists (select from public.shops l where l.slug = new.slug and l.id <> new.shop_id) then
    raise exception 'slug taken' using errcode = '23505';
  end if;
  return new;
end
$$;
create trigger shop_slugs_unique before insert or update on public.shop_slugs
  for each row execute function public.keep_past_slug_unique();

create function public.resolve_listing_slug(wanted text)
returns table (outcome text, target text)
language sql stable security definer set search_path = '' as $$
  select r.outcome, r.target
  from (
    select case
             when s.listing_status = 'published' and s.slug = wanted then 'published'
             when s.listing_status = 'published' then 'moved'
             -- Never published (no catalogue number): it stays the 404 it always was (D-061).
             when s.listing_status <> 'archived' or s.catalogue_number is null then null
             when s.merged_into is null then 'gone'
             -- A merged duplicate answers as its canonical listing: moved there, closed with it, or the 404.
             when t.listing_status = 'published' then 'moved'
             when t.listing_status = 'archived' then 'gone'
           end as outcome,
           case when s.listing_status = 'published' and s.slug <> wanted then s.slug
                when s.listing_status = 'archived' and s.catalogue_number is not null
                     and t.listing_status = 'published' then t.slug
           end as target
    from (select l.id from public.shops l where l.slug = wanted
          union all
          select h.shop_id from public.shop_slugs h where h.slug = wanted) hit
    join public.shops s on s.id = hit.id
    left join public.shops t on t.id = s.merged_into
  ) r
  where r.outcome is not null
  limit 1
$$;

-- The curator's reach: the columns the three changes write, the capability and owner rows a merge moves, the claims
-- and removal requests it waits for, and the revision a rename records. check_listing_staff runs as its own owner.
create policy "curator reads listings" on public.shops for select to listing_curator using (true);
create policy "curator changes listings" on public.shops for update to listing_curator using (true) with check (true);
grant select (id, slug, name, listing_status, merged_into, archived_at, catalogue_number, claim_status, claimed_at),
      update (slug, name, listing_status, merged_into, archived_at, claim_status, claimed_at, status_reason,
              status_changed_at, updated_at)
  on public.shops to listing_curator;
create policy "curator keeps past slugs" on public.shop_slugs for all to listing_curator using (true) with check (true);
grant select, insert, delete on public.shop_slugs to listing_curator;
create policy "curator moves capabilities" on public.shop_capabilities for all to listing_curator
  using (true) with check (true);
grant select (shop_id, term_id), update (shop_id) on public.shop_capabilities to listing_curator;
create policy "curator moves owners" on public.shop_memberships for all to listing_curator
  using (true) with check (true);
grant select (shop_id, user_id), update (shop_id), delete on public.shop_memberships to listing_curator;
create policy "curator checks claims" on public.claims for select to listing_curator using (true);
grant select (shop_id, status) on public.claims to listing_curator;
create policy "curator checks removal requests" on public.reports for select to listing_curator using (true);
grant select (shop_id, kind, status) on public.reports to listing_curator;
create policy "curator records renames" on public.shop_revisions for insert to listing_curator with check (true);
grant insert (shop_id, field, before, after, actor) on public.shop_revisions to listing_curator;
create policy "curator audits changes" on public.audit_events for insert to listing_curator with check (true);
grant insert (actor, action, subject_user, details) on public.audit_events to listing_curator; -- memberships' trigger
grant execute on function public.check_listing_staff(uuid, text), public.listing_reason(text),
                          public.fold_text(text) to listing_curator;
grant usage on schema extensions to listing_curator; -- fold_text uses unaccent

-- Whether a removal or privacy request about the listing is open (ticket 47): closing or merging waits for it.
create function public.removal_open(listing uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from public.reports r where r.shop_id = listing and r.kind = 'removal_privacy'
                 and r.status = 'pending')
$$;

-- A closed or withdrawn listing: published → archived. Its slugs answer 410, with no name (FR-019). 'done',
-- 'conflict' when it is no longer published, or 'reports' while a removal or privacy request about it is open.
create function public.archive_listing(actor uuid, session_token text, shop uuid, reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  changed record;
begin
  perform public.check_listing_staff(actor, session_token);
  if public.removal_open(shop) then
    return 'reports';
  end if;
  update public.shops
  set listing_status = 'archived', archived_at = now(), status_reason = why, status_changed_at = now(),
      updated_at = now()
  where id = shop and listing_status = 'published'
  returning id, slug into changed;
  if not found then
    return 'conflict';
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'listing.archived',
          jsonb_build_object('shop', shop, 'slug', changed.slug, 'from', 'published', 'to', 'archived', 'reason', why));
  return 'done';
end
$$;

-- A duplicate (draft, pending or published, as the editor saw it) merged into the listing with the slug given. Returns
-- 'done' with the canonical listing; 'conflict' when the duplicate changed meanwhile; 'claims', 'owners' or 'reports'
-- when an editor must decide those first. Raises 22023 for a duplicate that cannot be merged, or a canonical listing
-- that does not exist, is the duplicate itself, is closed or is itself merged.
create function public.merge_listing(actor uuid, session_token text, duplicate uuid, seen public.listing_status,
                                     canonical_slug text, reason text)
returns table (outcome text, canonical uuid)
language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  target uuid;
  dup record;
  into_shop record;
  capabilities integer;
  owners integer;
begin
  perform public.check_listing_staff(actor, session_token);
  if seen is null or seen not in ('draft', 'pending', 'published') then
    raise exception 'transition' using errcode = '22023';
  end if;
  select s.id into target from public.shops s where s.slug = canonical_slug and s.id <> duplicate;
  if not found then
    raise exception 'canonical' using errcode = '22023';
  end if;
  -- Both rows, in id order, so two merges at once wait for each other instead of deadlocking.
  perform from public.shops s where s.id in (duplicate, target) order by s.id for update;
  select s.id, s.slug, s.listing_status, s.claimed_at into dup from public.shops s where s.id = duplicate;
  if not found or dup.listing_status <> seen then
    return query select 'conflict', null::uuid;
    return;
  end if;
  -- Never into a closed or merged listing (archived_at), suppressed since or not: a merged one always has archived_at.
  select s.id, s.slug, s.listing_status, s.archived_at into into_shop from public.shops s where s.id = target;
  if into_shop.archived_at is not null then
    raise exception 'canonical' using errcode = '22023';
  end if;
  if public.removal_open(duplicate) then
    return query select 'reports', null::uuid;
    return;
  end if;
  if exists (select from public.claims c where c.shop_id = duplicate and c.status = 'pending') then
    return query select 'claims', null::uuid;
    return;
  end if;
  if exists (select from public.shop_memberships m where m.shop_id = into_shop.id)
     and exists (select from public.shop_memberships m where m.shop_id = duplicate
                 and m.user_id not in (select o.user_id from public.shop_memberships o where o.shop_id = into_shop.id))
  then
    return query select 'owners', null::uuid;
    return;
  end if;
  update public.shop_capabilities c set shop_id = into_shop.id
  where c.shop_id = duplicate
    and c.term_id not in (select k.term_id from public.shop_capabilities k where k.shop_id = into_shop.id);
  get diagnostics capabilities = row_count;
  perform set_config('app.actor', actor::text, true); -- the membership trigger's audit names the editor
  update public.shop_memberships m set shop_id = into_shop.id
  where m.shop_id = duplicate
    and m.user_id not in (select o.user_id from public.shop_memberships o where o.shop_id = into_shop.id);
  get diagnostics owners = row_count;
  delete from public.shop_memberships m where m.shop_id = duplicate; -- the same owners already hold the canonical one
  if owners > 0 then
    update public.shops s set claim_status = 'approved', claimed_at = coalesce(s.claimed_at, dup.claimed_at, current_date)
    where s.id = into_shop.id;
  end if;
  -- What was merged into the duplicate follows it: never a chain.
  update public.shops s set merged_into = into_shop.id where s.merged_into = duplicate;
  update public.shops s
  set listing_status = 'archived', archived_at = now(), merged_into = into_shop.id, claim_status = 'unclaimed',
      claimed_at = null, status_reason = why, status_changed_at = now(), updated_at = now()
  where s.id = duplicate;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'listing.merged',
          jsonb_build_object('shop', duplicate, 'slug', dup.slug, 'from', seen, 'into', into_shop.id,
                             'into_slug', into_shop.slug, 'capabilities_moved', capabilities, 'owners_moved', owners,
                             'reason', why));
  return query select 'done', into_shop.id;
end
$$;

-- A new name (2 to 120 characters) and the slug made from it, numbered on when another listing has or had it; the old
-- slug redirects (it becomes a past slug) if the listing was ever published (a catalogue number), and is dropped if it
-- never was, so an address that was never public never starts answering (D-061); a past slug of this listing comes back
-- as current. Returns 'done' with
-- the slug, or 'conflict' when the listing's slug is no longer the one the editor saw. Raises 22023 for a closed
-- listing or a name out of bounds.
create function public.rename_listing(actor uuid, session_token text, shop uuid, seen_slug text, new_name text,
                                      reason text)
returns table (outcome text, slug text)
language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  wanted text := trim(new_name);
  listing record;
  base text;
  candidate text;
  n integer := 1;
begin
  perform public.check_listing_staff(actor, session_token);
  if wanted is null or char_length(wanted) not between 2 and 120 then
    raise exception 'name' using errcode = '22023';
  end if;
  select s.slug, s.name, s.archived_at, s.catalogue_number into listing from public.shops s where s.id = shop for update;
  if not found or listing.slug <> seen_slug then
    return query select 'conflict', null::text;
    return;
  end if;
  if listing.archived_at is not null then
    raise exception 'archived' using errcode = '22023';
  end if;
  -- As a nomination's slug (0012): folded, anything but a-z and 0-9 a hyphen, at most 60 characters.
  base := trim(both '-' from left(trim(both '-' from
            regexp_replace(public.fold_text(wanted), '[^a-z0-9]+', '-', 'g')), 60));
  base := coalesce(nullif(base, ''), 'shop');
  candidate := base;
  loop
    exit when candidate = listing.slug; -- the same slug: only the name changes
    begin
      delete from public.shop_slugs h where h.slug = candidate and h.shop_id = shop;
      if listing.catalogue_number is not null then
        insert into public.shop_slugs (slug, shop_id) values (listing.slug, shop);
      end if;
      update public.shops s set slug = candidate where s.id = shop;
      exit;
    exception when unique_violation then
      null; -- another listing has or had it: try the next number
    end;
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  update public.shops s set name = wanted, updated_at = now() where s.id = shop;
  if wanted <> listing.name then
    insert into public.shop_revisions (shop_id, field, before, after, actor)
    values (shop, 'name', listing.name, wanted, actor);
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'listing.renamed',
          jsonb_build_object('shop', shop, 'from', listing.slug, 'to', candidate, 'reason', why));
  return query select 'done', candidate;
end
$$;

grant create on schema public to listing_curator, slug_resolver;
alter function public.archive_listing(uuid, text, uuid, text) owner to listing_curator;
alter function public.merge_listing(uuid, text, uuid, public.listing_status, text, text) owner to listing_curator;
alter function public.rename_listing(uuid, text, uuid, text, text, text) owner to listing_curator;
alter function public.removal_open(uuid) owner to listing_curator;
alter function public.resolve_listing_slug(text) owner to slug_resolver;
alter function public.keep_slug_unique() owner to slug_resolver;
alter function public.keep_past_slug_unique() owner to slug_resolver;
revoke create on schema public from listing_curator, slug_resolver;
grant execute on function public.archive_listing(uuid, text, uuid, text),
                          public.merge_listing(uuid, text, uuid, public.listing_status, text, text),
                          public.rename_listing(uuid, text, uuid, text, text, text) to atlas_app;
grant execute on function public.resolve_listing_slug(text) to atlas_public;

-- 0009's status change. A suppression asked of a published listing also hides one closed meanwhile (a removal or
-- privacy request: the 404, never the 410), as does suppressing a closed one; a restore returns a closed listing to
-- closed, never to the atlas. The audit event records the status found and the one set.
create or replace function public.change_listing_status(actor uuid, session_token text, shop uuid,
                                                        seen public.listing_status, target public.listing_status,
                                                        reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  prior record;
  final public.listing_status;
begin
  perform public.check_listing_staff(actor, session_token);
  if (seen, target) not in (('draft', 'published'), ('pending', 'published'), ('published', 'suppressed'),
                            ('suppressed', 'published'), ('archived', 'suppressed')) then
    raise exception 'transition' using errcode = '22023';
  end if;
  select s.slug, s.listing_status, s.archived_at, s.location_precision, s.location is null as no_point into prior
  from public.shops s where s.id = shop for update;
  if not found
     or not (prior.listing_status = seen
             or (seen = 'published' and target = 'suppressed' and prior.listing_status = 'archived')) then
    return 'conflict';
  end if;
  final := case when target = 'published' and prior.archived_at is not null then 'archived' else target end;
  if final = 'published' and prior.location_precision = 'exact' and prior.no_point then
    raise exception 'point' using errcode = '22023';
  end if;
  update public.shops
  set listing_status = final, status_reason = why, status_changed_at = now(), updated_at = now()
  where id = shop;
  insert into public.audit_events (actor, action, details)
  values (actor::text,
          case when seen = 'suppressed' then 'listing.restored'
               when target = 'suppressed' then 'listing.suppressed'
               else 'listing.published' end,
          jsonb_build_object('shop', shop, 'slug', prior.slug, 'from', prior.listing_status, 'to', final,
                             'reason', why));
  return 'done';
end
$$;
-- The publisher reads whether a listing was closed.
grant select (archived_at) on public.shops to listing_publisher;

drop function public.staff_listings(uuid, text);
create function public.staff_listings(actor uuid, session_token text)
returns table (id uuid, slug text, name text, place text, listing_status public.listing_status,
               location_precision public.location_precision, has_point boolean, status_reason text,
               status_changed_at timestamptz, archived_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select s.id, s.slug, s.name, p.name_en, s.listing_status, s.location_precision, s.location is not null,
           s.status_reason, s.status_changed_at, s.archived_at
    from public.shops s join public.places p on p.id = s.place_id
    order by s.name, s.id;
end
$$;
grant create on schema public to listing_publisher;
alter function public.staff_listings(uuid, text) owner to listing_publisher;
revoke create on schema public from listing_publisher;
grant execute on function public.staff_listings(uuid, text) to atlas_app;
