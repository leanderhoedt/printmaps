-- Ticket 31 (FR-019, FR-035; TEST-SEAMS S6 D16 and D20, S2 merge): old and duplicate addresses keep working safely.
-- - shop_slugs: the slugs a listing had before a rename. A slug belongs to one listing for ever, current or past: no
--   other listing may take it (a trigger; the nomination approval of 0012 numbers on, as for a taken slug), so an old
--   link never leads to another shop.
-- - shops.merged_into: a duplicate merged into its canonical listing is archived and points at it. Never a chain: a
--   listing is merged only into one that is not archived.
-- - resolve_listing_slug(slug), for proxy.ts: 'published' (the profile), 'moved' with the slug to send a 308 to (a past
--   slug of a published listing; a merged duplicate's slug when its canonical listing is published), 'gone' (the 410:
--   an archived listing that was once published, closed or withdrawn, or merged into one that is not published), or
--   nothing: the 404 of an unknown slug, for drafts, pending and suppressed listings (moderation and privacy) and
--   anything never published. Redirects lead to published listings only.
-- - archive_listing, merge_listing and rename_listing: staff only (check_listing_staff, 0009), from the state the editor
--   saw, each with a reason and an audit event, as their own owner, listing_curator. Merging moves the duplicate's
--   capability rows the canonical listing lacks (provenance kept: the rows move whole) and its owners, and refuses while
--   the duplicate has pending claims or both have different owners: an editor decides those first (tickets 39, 49).
-- - change_listing_status gains archived → suppressed: a privacy request about a closed shop gives the 404, never the
--   410 (FR-019); a merged duplicate is never published again.
-- - staff_listings lists archived listings too, so an editor can still act on them.
-- Rollback, in a new migration: restore 0009's change_listing_status and staff_listings, drop the three staff
-- functions, resolve_listing_slug, the trigger and its function, the table, the column, and the two roles.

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

alter table public.shops add column merged_into uuid references public.shops (id);
alter table public.shops add constraint shops_merged
  check (merged_into is null or (merged_into <> id and listing_status in ('archived', 'suppressed')));

-- The resolver reads what decides a slug's answer, never a name, a point or a contact detail.
create policy "slug resolver reads listings" on public.shops for select to slug_resolver using (true);
grant select (id, slug, listing_status, catalogue_number, merged_into) on public.shops to slug_resolver;
create policy "slug resolver reads past slugs" on public.shop_slugs for select to slug_resolver using (true);
grant select on public.shop_slugs to slug_resolver;

-- A slug is one listing's for ever.
create function public.keep_slug_unique() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from public.shop_slugs h where h.slug = new.slug and h.shop_id <> new.id) then
    raise exception 'slug taken' using errcode = '23505';
  end if;
  return new;
end
$$;
create trigger shops_slug_unique before insert or update of slug on public.shops
  for each row execute function public.keep_slug_unique();

create function public.resolve_listing_slug(wanted text)
returns table (outcome text, target text)
language sql stable security definer set search_path = '' as $$
  select r.outcome, r.target
  from (
    select case
             when s.listing_status = 'published' and s.slug = wanted then 'published'
             when s.listing_status = 'published' then 'moved'
             -- Never published (no catalogue number): it stays the 404 it always was.
             when s.listing_status = 'archived' and s.catalogue_number is not null and t.listing_status = 'published'
               then 'moved'
             when s.listing_status = 'archived' and s.catalogue_number is not null then 'gone'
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
-- it checks, the revision a rename records, and what check_listing_staff reads (as 0009 grants listing_publisher).
create policy "curator reads listings" on public.shops for select to listing_curator using (true);
create policy "curator changes listings" on public.shops for update to listing_curator using (true) with check (true);
grant select (id, slug, name, listing_status, merged_into, claim_status, claimed_at),
      update (slug, name, listing_status, merged_into, claim_status, claimed_at, status_reason, status_changed_at,
              updated_at)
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
create policy "curator records renames" on public.shop_revisions for insert to listing_curator with check (true);
grant insert (shop_id, field, before, after, actor) on public.shop_revisions to listing_curator;
create policy "curator checks roles" on public.role_assignments for select to listing_curator using (true);
grant select (user_id, role) on public.role_assignments to listing_curator;
create policy "curator checks step-ups" on public.staff_step_ups for select to listing_curator using (true);
grant select (session_id, user_id, factor_id) on public.staff_step_ups to listing_curator;
create policy "curator checks factors" on public.staff_factors for select to listing_curator using (true);
grant select (id, registered_at) on public.staff_factors to listing_curator;
grant usage on schema auth to listing_curator;
create policy "curator checks sessions" on auth.session for select to listing_curator using (true);
grant select (id, token, "userId", "expiresAt", "createdAt") on auth.session to listing_curator;
create policy "curator audits changes" on public.audit_events for insert to listing_curator with check (true);
grant insert (actor, action, subject_user, details) on public.audit_events to listing_curator; -- memberships' trigger
grant execute on function public.check_listing_staff(uuid, text), public.listing_reason(text),
                          public.fold_text(text) to listing_curator;
grant usage on schema extensions to listing_curator; -- fold_text uses unaccent

-- A closed or withdrawn listing: published → archived. Its slugs answer 410, with no name (FR-019).
create function public.archive_listing(actor uuid, session_token text, shop uuid, reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  changed record;
begin
  perform public.check_listing_staff(actor, session_token);
  update public.shops
  set listing_status = 'archived', status_reason = why, status_changed_at = now(), updated_at = now()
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
-- 'done' with the canonical listing; 'conflict' when the duplicate changed meanwhile; 'claims' or 'owners' when an
-- editor must decide those first. Raises 22023 for a duplicate that cannot be merged or a canonical listing that does
-- not exist, is the duplicate itself or is archived.
create function public.merge_listing(actor uuid, session_token text, duplicate uuid, seen public.listing_status,
                                     canonical_slug text, reason text)
returns table (outcome text, canonical uuid)
language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  dup record;
  into_shop record;
  capabilities integer;
  owners integer;
begin
  perform public.check_listing_staff(actor, session_token);
  if seen is null or seen not in ('draft', 'pending', 'published') then
    raise exception 'transition' using errcode = '22023';
  end if;
  select s.id, s.slug, s.listing_status, s.claimed_at into dup from public.shops s where s.id = duplicate for update;
  if not found or dup.listing_status <> seen then
    return query select 'conflict', null::uuid;
    return;
  end if;
  select s.id, s.slug, s.listing_status into into_shop
  from public.shops s where s.slug = canonical_slug and s.id <> duplicate for update;
  if not found or into_shop.listing_status = 'archived' then
    raise exception 'canonical' using errcode = '22023';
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
  update public.shops s
  set listing_status = 'archived', merged_into = into_shop.id, claim_status = 'unclaimed', claimed_at = null,
      status_reason = why, status_changed_at = now(), updated_at = now()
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
-- slug redirects (it becomes a past slug), and a past slug of this listing comes back as current. Returns 'done' with
-- the slug, or 'conflict' when the listing's slug is no longer the one the editor saw. Raises 22023 for an archived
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
  select s.slug, s.name, s.listing_status into listing from public.shops s where s.id = shop for update;
  if not found or listing.slug <> seen_slug then
    return query select 'conflict', null::text;
    return;
  end if;
  if listing.listing_status = 'archived' then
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
      insert into public.shop_slugs (slug, shop_id) values (listing.slug, shop);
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
alter function public.resolve_listing_slug(text) owner to slug_resolver;
alter function public.keep_slug_unique() owner to slug_resolver;
revoke create on schema public from listing_curator, slug_resolver;
grant execute on function public.archive_listing(uuid, text, uuid, text),
                          public.merge_listing(uuid, text, uuid, public.listing_status, text, text),
                          public.rename_listing(uuid, text, uuid, text, text, text) to atlas_app;
grant execute on function public.resolve_listing_slug(text) to atlas_public;

-- 0009's status change, with archived → suppressed (privacy: the 404, never the 410) and no publishing of a merged
-- duplicate.
create or replace function public.change_listing_status(actor uuid, session_token text, shop uuid,
                                                        seen public.listing_status, target public.listing_status,
                                                        reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  why text := public.listing_reason(reason);
  changed record;
begin
  perform public.check_listing_staff(actor, session_token);
  if (seen, target) not in (('draft', 'published'), ('pending', 'published'), ('published', 'suppressed'),
                            ('suppressed', 'published'), ('archived', 'suppressed')) then
    raise exception 'transition' using errcode = '22023';
  end if;
  if target = 'published' and exists (
    select from public.shops where id = shop and location_precision = 'exact' and location is null
  ) then
    raise exception 'point' using errcode = '22023';
  end if;
  if target = 'published' and exists (select from public.shops where id = shop and merged_into is not null) then
    raise exception 'merged' using errcode = '22023';
  end if;
  update public.shops
  set listing_status = target, status_reason = why, status_changed_at = now(), updated_at = now()
  where id = shop and listing_status = seen
  returning id, slug into changed;
  if not found then
    return 'conflict';
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text,
          case when seen = 'suppressed' then 'listing.restored'
               when target = 'suppressed' then 'listing.suppressed'
               else 'listing.published' end,
          jsonb_build_object('shop', shop, 'slug', changed.slug, 'from', seen, 'to', target, 'reason', why));
  return 'done';
end
$$;
-- The publisher reads whether a listing was merged.
grant select (merged_into) on public.shops to listing_publisher;

create or replace function public.staff_listings(actor uuid, session_token text)
returns table (id uuid, slug text, name text, place text, listing_status public.listing_status,
               location_precision public.location_precision, has_point boolean, status_reason text,
               status_changed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select s.id, s.slug, s.name, p.name_en, s.listing_status, s.location_precision, s.location is not null,
           s.status_reason, s.status_changed_at
    from public.shops s join public.places p on p.id = s.place_id
    order by s.name, s.id;
end
$$;
