-- Ticket 57 (FR-036; docs/05 "Listing source requirements"; TEST-SEAMS S10; D-052, D-059, D-042): approving a checked
-- batch, and rolling it back.
-- - Approving creates one private draft listing per ready row; publishing stays ticket 25's, one listing at a time.
--   The batch's source is kept (licence, attribution, acquisition method, allowed-use assessment, date obtained), and
--   each row's capabilities become `imported` evidence of that source, dated when the data was obtained.
-- - The file is the one the editor checked as far as its SHA-256 shows (the preview's hash and the file both come from
--   the editor's browser, so it guards against a mix-up, not a forgery); either way every row is checked again here
--   (0034 `import_check`) and skipped, with its reason, when its postal code or point
--   would be refused, when it would bring back a value erased from a candidate listing or a point for a "town only"
--   one, or when it may duplicate a listing and the editor has not marked it "not a duplicate" (FR-022: a person
--   decides). An import never changes an existing listing, so it can never restore what a privacy decision removed.
-- - Contact details are kept but not shown: a listing shows an email or phone only with a recorded permission (D-042),
--   which an import does not give (`contact_permission_on` stays empty).
-- - Rolling back a batch: each of its listings nobody has touched since (no owner, claim, report, proposal, revision,
--   rename, merge, other evidence or edit after its last status change) is deleted if it is still a draft (never
--   public, so it can be imported again from a corrected file without matching itself; ADR-0010) and suppressed if it
--   was published; any other is left as it is and named for an editor. Once only.
-- Both are audited without row values. Staff only, as catalogue_importer (0034).
-- Rollback, in a new migration: drop the two functions and staff_import_batches, shops.import_batch_id, import_batches,
-- the sources columns, the four foreign-key indexes, and the policies and grants below.

alter table public.sources add column acquisition_method text, add column allowed_use text;

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id),
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  created integer not null default 0 check (created >= 0),
  -- [{ n, reason }]: the rows not imported and why (never their values).
  skipped jsonb not null default '[]',
  created_by uuid not null,
  created_at timestamptz not null default now(),
  rolled_back_at timestamptz,
  rolled_back_by uuid,
  -- { deleted, suppressed, kept: [{ id, name, slug }] }
  rollback jsonb
);
alter table public.import_batches enable row level security;
alter table public.shops add column import_batch_id uuid references public.import_batches (id);
create index shops_import_batch on public.shops (import_batch_id) where import_batch_id is not null;
-- A rollback deletes up to 5,000 drafts: each deletion checks the keys that point at a listing, and these four had no
-- index (every listing deletion gains from them).
create index shops_merged_into on public.shops (merged_into) where merged_into is not null;
create index submissions_shop on public.submissions (shop_id) where shop_id is not null;
create index submissions_hinted_shop on public.submissions (hinted_shop_id) where hinted_shop_id is not null;
create index shop_revisions_shop on public.shop_revisions (shop_id);

create policy "importer keeps batches" on public.import_batches for all to catalogue_importer
  using (true) with check (true);
grant select, insert, update on public.import_batches to catalogue_importer;
create policy "importer records sources" on public.sources for all to catalogue_importer using (true) with check (true);
grant select (id, name, license, captured_at),
  insert (source_type, name, origin_url, license, attribution, captured_at, acquisition_method, allowed_use)
  on public.sources to catalogue_importer;
-- The shop write's own check (check_shop_place, writer's rights) reads the place whole.
grant select on public.places to catalogue_importer;
create policy "importer adds drafts" on public.shops for insert to catalogue_importer
  with check (listing_status = 'draft' and import_batch_id is not null);
create policy "importer rolls back its listings" on public.shops for update to catalogue_importer
  using (import_batch_id is not null and listing_status = 'published')
  with check (import_batch_id is not null and listing_status = 'suppressed');
create policy "importer deletes its drafts" on public.shops for delete to catalogue_importer
  using (import_batch_id is not null and listing_status = 'draft');
grant select (claim_status, created_at, updated_at, import_batch_id, merged_into) on public.shops to catalogue_importer;
grant insert (slug, name, place_id, postal_code, location, location_precision, website, public_email, public_phone,
              contact_source, description, listing_status, import_batch_id),
  update (listing_status, status_reason, status_changed_at, updated_at), delete
  on public.shops to catalogue_importer;
create policy "importer adds imported evidence" on public.shop_capabilities for insert to catalogue_importer
  with check (evidence_level = 'imported' and source_id is not null);
create policy "importer reads capabilities" on public.shop_capabilities for select to catalogue_importer using (true);
grant select (shop_id, evidence_level, source_id),
  insert (shop_id, term_id, provision, evidence_level, source_id, confirmed_at) on public.shop_capabilities
  to catalogue_importer;
create policy "importer reads terms" on public.taxonomy_terms for select to catalogue_importer using (true);
grant select (id, active) on public.taxonomy_terms to catalogue_importer;
create policy "importer audits" on public.audit_events for insert to catalogue_importer with check (true);
grant insert (actor, action, details) on public.audit_events to catalogue_importer;
-- Whether anyone has touched a listing of the batch (ids only).
create policy "importer reads memberships" on public.shop_memberships for select to catalogue_importer using (true);
grant select (shop_id) on public.shop_memberships to catalogue_importer;
create policy "importer reads claims" on public.claims for select to catalogue_importer using (true);
grant select (shop_id) on public.claims to catalogue_importer;
create policy "importer reads reports" on public.reports for select to catalogue_importer using (true);
grant select (shop_id) on public.reports to catalogue_importer;
create policy "importer reads proposals" on public.capability_proposals for select to catalogue_importer using (true);
grant select (shop_id) on public.capability_proposals to catalogue_importer;
create policy "importer reads revisions" on public.shop_revisions for select to catalogue_importer using (true);
grant select (shop_id) on public.shop_revisions to catalogue_importer;
create policy "importer reads checks" on public.capability_checks for select to catalogue_importer using (true);
grant select (shop_id) on public.capability_checks to catalogue_importer;
create policy "importer reads past slugs" on public.shop_slugs for select to catalogue_importer using (true);
grant select (shop_id, slug) on public.shop_slugs to catalogue_importer;
grant execute on function public.listing_reason(text) to catalogue_importer;
grant select (slug, status_changed_at) on public.shops to catalogue_importer;

-- `source`: { name, type, url, licence, acquisition, captured (YYYY-MM-DD), attribution, allowedUse }, as
-- lib/imports/rows.ts reads it, checked again here. `rows`: the rows the app found ready, as import_check takes them,
-- each with `capabilities` ([{ term, provision }]). `confirmed`: the row numbers the editor marked "not a duplicate".
create function public.import_apply(actor uuid, session_token text, source jsonb, file_sha256 text, rows jsonb,
                                    confirmed integer[] default '{}')
returns table (batch uuid, created integer, skipped jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  src uuid;
  made uuid;
  r record;
  why text;
  base text;
  candidate text;
  k integer;
  shop uuid;
  done integer := 0;
  -- The rows skipped and why, gathered as arrays (appending to one jsonb value copies it each time).
  skipped_n integer[] := '{}';
  skipped_why text[] := '{}';
  passed jsonb;
  captured date;
begin
  perform public.check_listing_staff(actor, session_token);
  if coalesce(file_sha256, '') !~ '^[0-9a-f]{64}$' or jsonb_typeof(rows) <> 'array'
     or jsonb_array_length(rows) not between 1 and 5000
     or coalesce(source ->> 'type', '') not in ('manual', 'shop_website', 'self_report', 'other')
     or char_length(trim(coalesce(source ->> 'name', ''))) not between 2 and 200
     or char_length(trim(coalesce(source ->> 'licence', ''))) not between 2 and 200
     or char_length(trim(coalesce(source ->> 'acquisition', ''))) not between 3 and 500
     or char_length(trim(coalesce(source ->> 'attribution', ''))) not between 2 and 500
     or char_length(trim(coalesce(source ->> 'allowedUse', ''))) not between 10 and 2000
     or coalesce(source ->> 'captured', '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'import' using errcode = '22023';
  end if;
  captured := (source ->> 'captured')::date;
  if captured > (now() at time zone 'Europe/Brussels')::date then
    raise exception 'import' using errcode = '22023';
  end if;
  insert into public.sources (source_type, name, origin_url, license, attribution, captured_at, acquisition_method,
                              allowed_use)
  values ((source ->> 'type')::public.source_type, trim(source ->> 'name'), nullif(trim(source ->> 'url'), ''),
          trim(source ->> 'licence'), trim(source ->> 'attribution'), captured, trim(source ->> 'acquisition'),
          trim(source ->> 'allowedUse'))
  returning id into src;
  insert into public.import_batches (source_id, file_sha256, created_by)
  values (src, file_sha256, actor) returning id into made;
  for r in
    select x.value as input, c.n, c.candidates, c.postal_ok, c.point_problem, c.refused, p.id as place
    from jsonb_array_elements(rows) x
    join public.import_check(actor, session_token, rows) c on c.n = (x.value ->> 'n')::integer
    left join public.places p on p.slug = x.value ->> 'place'
    order by c.n
  loop
    why := case when r.place is null or coalesce(trim(r.input ->> 'name'), '') = '' then 'place'
                when r.postal_ok is false then 'postal'
                when r.point_problem is not null then 'point'
                when jsonb_array_length(r.refused) > 0 then 'refused'
                when jsonb_array_length(r.candidates) > 0 and not (r.n = any (confirmed)) then 'duplicate'
           end;
    if why is not null then
      skipped_n := skipped_n || r.n;
      skipped_why := skipped_why || why;
      continue;
    end if;
    -- The slug as a nomination's (0012): the folded name, a number on when taken, now or before (0030's triggers).
    base := coalesce(nullif(trim(both '-' from left(trim(both '-' from
              regexp_replace(public.fold_text(r.input ->> 'name'), '[^a-z0-9]+', '-', 'g')), 60)), ''), 'shop');
    candidate := base;
    k := 1;
    loop
      -- Taken now or before (0030's past slugs): try the next number without opening a subtransaction.
      -- ponytail: rows that share a name probe -2, -3 … each time (1,000 alike: about 2 s); keep a per-name counter if
      -- such files are real.
      if not exists (select from public.shops l where l.slug = candidate)
         and not exists (select from public.shop_slugs h where h.slug = candidate) then
      begin
        insert into public.shops (slug, name, place_id, postal_code, location, location_precision, website,
                                  public_email, public_phone, contact_source, description, listing_status,
                                  import_batch_id)
        values (candidate, trim(r.input ->> 'name'), r.place, nullif(r.input ->> 'postal_code', ''),
                case when r.input ->> 'lng' is not null and r.input ->> 'lat' is not null
                     then extensions.st_point((r.input ->> 'lng')::double precision,
                                              (r.input ->> 'lat')::double precision, 4326)::extensions.geography end,
                case when r.input ->> 'lng' is not null then 'exact' else 'city' end::public.location_precision,
                nullif(r.input ->> 'website', ''), nullif(r.input ->> 'email', ''), nullif(r.input ->> 'phone', ''),
                (source ->> 'type')::public.source_type, nullif(r.input ->> 'description', ''), 'draft', made)
        returning id into shop;
        exit;
      exception when unique_violation then
        null; -- taken by an import or approval committing at the same moment
      end;
      end if;
      k := k + 1;
      candidate := base || '-' || k;
    end loop;
    insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, source_id, confirmed_at)
    select shop, t.id, (c ->> 'provision')::public.provision, 'imported', src, captured
    from jsonb_array_elements(coalesce(r.input -> 'capabilities', '[]')) c
    join public.taxonomy_terms t on t.id = c ->> 'term' and t.active;
    done := done + 1;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('n', x.n, 'reason', x.why) order by x.n), '[]') into passed
  from unnest(skipped_n, skipped_why) as x(n, why);
  update public.import_batches set created = done, skipped = passed where id = made;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'import.applied', jsonb_build_object('batch', made, 'source', src, 'created', done,
                                                            'skipped', jsonb_array_length(passed)));
  return query select made, done, passed;
end
$$;

-- Rolls a batch back once (see the header). Returns what happened, with the listings left for an editor.
create function public.import_rollback(actor uuid, session_token text, target uuid, reason text)
returns table (deleted integer, suppressed uuid[], kept jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  why text;
  gone integer;
  hidden uuid[];
  left_alone jsonb;
begin
  perform public.check_listing_staff(actor, session_token);
  why := public.listing_reason(reason); -- 3 to 500 characters, as every listing change
  perform from public.import_batches b where b.id = target and b.rolled_back_at is null for update;
  if not found then
    raise exception 'batch' using errcode = 'P0002';
  end if;
  -- One statement: the deletions and suppressions see the same listings, and no temporary table is needed.
  with touched as (
    select s.id, s.name, s.slug, s.listing_status,
           -- Edited since: the insert sets created_at and updated_at to one now(), and a publish or another status
           -- change (ticket 25) sets updated_at and status_changed_at to one; a later edit is after both. A rename
           -- leaves a past slug (0030).
           s.updated_at > coalesce(s.status_changed_at, s.created_at)
           or exists (select from public.shop_slugs h where h.shop_id = s.id)
           or s.claim_status <> 'unclaimed'
           or s.merged_into is not null
           or s.listing_status not in ('draft', 'published')
           or exists (select from public.shop_memberships m where m.shop_id = s.id)
           or exists (select from public.claims c where c.shop_id = s.id)
           or exists (select from public.reports p where p.shop_id = s.id)
           or exists (select from public.capability_proposals p where p.shop_id = s.id)
           or exists (select from public.shop_revisions v where v.shop_id = s.id)
           or exists (select from public.capability_checks k where k.shop_id = s.id) -- an editor's check, even withdrawn
           or exists (select from public.shops o where o.merged_into = s.id)
           or exists (select from public.shop_capabilities c
                      where c.shop_id = s.id and (c.evidence_level <> 'imported' or c.source_id is distinct from
                            (select b.source_id from public.import_batches b where b.id = target)))
             as kept
    from public.shops s where s.import_batch_id = target
  ),
  removed as (
    delete from public.shops s using touched t
    where s.id = t.id and not t.kept and t.listing_status = 'draft'
    returning s.id
  ),
  changed as (
    update public.shops s
    set listing_status = 'suppressed', status_reason = why, status_changed_at = now(), updated_at = now()
    from touched t where s.id = t.id and not t.kept and t.listing_status = 'published'
    returning s.id
  )
  select (select count(*) from removed)::integer, (select coalesce(array_agg(c.id), '{}') from changed c),
         (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'slug', t.slug) order by t.name),
                          '[]') from touched t where t.kept)
  into gone, hidden, left_alone;
  update public.import_batches
  set rolled_back_at = now(), rolled_back_by = actor,
      rollback = jsonb_build_object('deleted', gone, 'suppressed', cardinality(hidden), 'kept', left_alone)
  where id = target;
  -- Each suppression as ticket 25 records one, then the rollback with the ids it touched (never values).
  insert into public.audit_events (actor, action, details)
  select actor::text, 'listing.suppressed',
         jsonb_build_object('shop', s.id, 'slug', s.slug, 'from', 'published', 'to', 'suppressed', 'reason', why,
                            'batch', target)
  from public.shops s where s.id = any (hidden);
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'import.rolled_back',
          jsonb_build_object('batch', target, 'deleted', gone, 'suppressed', hidden,
                             'kept', (select coalesce(jsonb_agg(k -> 'id'), '[]') from jsonb_array_elements(left_alone) k),
                             'reason', why));
  return query select gone, hidden, left_alone;
end
$$;

-- Staff only: the batches, newest first, with their source and outcome.
create function public.staff_import_batches(actor uuid, session_token text)
returns table (id uuid, source text, licence text, captured date, created integer, skipped integer,
               created_at timestamptz, rolled_back_at timestamptz, rollback jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select b.id, s.name, s.license, s.captured_at::date, b.created, jsonb_array_length(b.skipped), b.created_at,
           b.rolled_back_at, b.rollback
    from public.import_batches b join public.sources s on s.id = b.source_id
    order by b.created_at desc
    limit 100;
end
$$;

grant create on schema public to catalogue_importer;
alter function public.import_apply(uuid, text, jsonb, text, jsonb, integer[]) owner to catalogue_importer;
alter function public.import_rollback(uuid, text, uuid, text) owner to catalogue_importer;
alter function public.staff_import_batches(uuid, text) owner to catalogue_importer;
revoke create on schema public from catalogue_importer;
grant execute on function public.import_apply(uuid, text, jsonb, text, jsonb, integer[]),
  public.import_rollback(uuid, text, uuid, text), public.staff_import_batches(uuid, text) to atlas_app;
