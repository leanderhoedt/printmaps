-- Ticket 38 (FR-021, FR-035, FR-013; spec §8 scenario 4; TEST-SEAMS S2 C-XSS): anyone suggests a correction to a
-- published listing or reports a problem with it; nothing public changes until an editor decides. An approved
-- correction of a listing's name, website, postal code or description applies as a revision: the listing changes,
-- and shop_revisions keeps the field's value before and after (as stored, a postal code normalised), the report it came from, the editor and the time. A
-- rejection changes nothing. Every report and decision is audited; a report's text is stored as text and shown as text.
--
-- The public form writes through atlas_app, as a nomination does (a pending report only, with these columns). The
-- decisions run as their own NOLOGIN owner, report_reviewer, after check_listing_staff (the editor or admin role and a
-- live, stepped-up session), and decide only a report still pending.
--
-- Rollback: drop the two functions, the two tables, the three types and the domain, their policies and grants, then the
-- role, in a new migration. Changes applied through it stay on the listings; their revisions go with the table (the audit log
-- keeps each decision).
do $$
begin
  if not exists (select from pg_roles where rolname = 'report_reviewer') then
    create role report_reviewer nologin noinherit;
  end if;
end
$$;
-- The migration role must be able to own, replace and drop what this role owns (Neon: no superuser).
grant report_reviewer to current_user;

create type public.report_kind as enum ('correction', 'report_problem');
create type public.report_field as enum ('name', 'website', 'postal_code', 'description', 'capability', 'other');
create type public.report_status as enum ('pending', 'approved', 'rejected');

-- A public web address: the rule of submissions.website (0001) and isPublicWebsite (lib/external-link.ts). http or
-- https, a named host whose last label is letters or punycode (no IP literal, no single label), no credentials, and no
-- local or internal name. A report's evidence and an applied website must be one.
create domain public.web_address as text check (
  char_length(value) <= 2048
  and value ~* '^https?://[^/@\s?#:]+\.(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})(?::[0-9]{1,5})?(?:[/?#]|$)'
  and value !~* '^https?://[^/?#]*\.(?:localhost|local|internal|lan|home|corp|arpa)(?::[0-9]{1,5})?(?:[/?#]|$)'
);

-- Private: no projection reads reports or revisions. The visitor's email is never stored: it only receives the receipt.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  kind public.report_kind not null,
  field public.report_field,
  suggested_value text check (char_length(suggested_value) between 1 and 500),
  evidence_url public.web_address,
  details text check (char_length(details) <= 1000),
  status public.report_status not null default 'pending',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  decision_reason text,
  internal_note text check (char_length(internal_note) <= 2000),
  -- A correction names a field and a value; a problem report says what is wrong.
  check (kind <> 'correction' or (field is not null and suggested_value is not null)),
  check (kind <> 'report_problem' or (field is null and char_length(details) >= 10)),
  check ((status = 'pending') = (decided_at is null)),
  check (status = 'pending' or (decided_by is not null and decision_reason is not null))
);
alter table public.reports enable row level security;

create table public.shop_revisions (
  id bigint generated always as identity primary key,
  shop_id uuid not null references public.shops (id) on delete cascade,
  field public.report_field not null,
  before text,
  after text,
  report_id uuid references public.reports (id) on delete set null,
  actor uuid not null,
  created_at timestamptz not null default now()
);
alter table public.shop_revisions enable row level security;

-- The public form, through atlas_app: a pending report with these columns only (the app makes its id, so it reads
-- nothing back).
create policy "app files reports" on public.reports for insert to atlas_app with check (status = 'pending');
grant insert (id, shop_id, kind, field, suggested_value, evidence_url, details) on public.reports to atlas_app;

-- The reviewer.
create policy "report reviewer reads reports" on public.reports for select to report_reviewer using (true);
create policy "report reviewer decides reports" on public.reports for update to report_reviewer
  using (true) with check (true);
grant select (id, shop_id, kind, field, suggested_value, evidence_url, details, status, created_at,
              decided_at, decision_reason, internal_note),
      update (status, decided_at, decided_by, decision_reason, internal_note)
  on public.reports to report_reviewer;
create policy "report reviewer reads listings" on public.shops for select to report_reviewer using (true);
create policy "report reviewer applies corrections" on public.shops for update to report_reviewer
  using (true) with check (true);
grant select (id, slug, name, website, postal_code, description),
      update (name, website, postal_code, description, updated_at)
  on public.shops to report_reviewer;
-- check_shop_place (a writer's-rights trigger) reads the place row of a changed postal code and, for a listing with a
-- stored point, its country's coverage area, with PostGIS types. Both are public reference data.
create policy "report reviewer reads places" on public.places for select to report_reviewer using (true);
grant select on public.places to report_reviewer;
create policy "report reviewer reads coverage" on public.coverage_areas for select to report_reviewer using (true);
grant select (country, boundary) on public.coverage_areas to report_reviewer;
grant usage on schema extensions to report_reviewer;
create policy "report reviewer keeps revisions" on public.shop_revisions for all to report_reviewer
  using (true) with check (true);
grant select, insert (shop_id, field, before, after, report_id, actor) on public.shop_revisions to report_reviewer;
create policy "report reviewer audits decisions" on public.audit_events for insert to report_reviewer
  with check (true);
grant insert (actor, action, details) on public.audit_events to report_reviewer;
grant execute on function public.check_listing_staff(uuid, text), public.listing_reason(text) to report_reviewer;

-- The queue: every pending report, oldest first, then the 50 latest decisions, with the listing's name and slug and,
-- for an applied correction, the value before and after.
create function public.staff_reports(actor uuid, session_token text)
returns table (id uuid, shop_id uuid, shop_name text, shop_slug text, kind public.report_kind,
               field public.report_field, suggested_value text, evidence_url text, details text,
               status public.report_status, created_at timestamptz, decided_at timestamptz,
               decision_reason text, internal_note text, before text, after text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    select r.id, r.shop_id, s.name, s.slug, r.kind, r.field, r.suggested_value, r.evidence_url::text, r.details,
           r.status, r.created_at, r.decided_at, r.decision_reason, r.internal_note,
           v.before, v.after
    from public.reports r
    join public.shops s on s.id = r.shop_id
    left join public.shop_revisions v on v.report_id = r.id
    where r.status = 'pending'
       or r.id in (select d.id from public.reports d where d.status <> 'pending'
                   order by d.decided_at desc, d.id limit 50)
    order by r.status <> 'pending', case when r.status = 'pending' then r.created_at end, r.decided_at desc, r.id;
end
$$;

-- Approves (an applicable correction changes the listing and keeps a revision; a problem report or another field is
-- acknowledged and changes nothing) or rejects a pending report, with a reason and an optional internal note. Returns
-- 'done' with the listing and whether it changed (its cache must expire); 'conflict' when no longer pending. Raises
-- 22023 for another decision, a reason or note out of bounds, or a value the listing cannot take (a website that is not
-- a public web address, a name of the wrong length; the place trigger refuses a postal code from another place). Only
-- the corrected column is written, so the place trigger runs for a postal code only.
create function public.decide_report(actor uuid, session_token text, report uuid, decision public.report_status,
                                     reason text, note text)
returns table (outcome text, shop uuid, changed boolean)
language plpgsql security definer set search_path = '' as $$
declare
  why text;
  memo text := nullif(trim(note), '');
  r record;
  old_value text;
  new_value text;
  applied boolean := false;
begin
  perform public.check_listing_staff(actor, session_token);
  why := public.listing_reason(reason);
  if decision is null or decision not in ('approved', 'rejected') or char_length(memo) > 2000 then
    raise exception 'decision' using errcode = '22023';
  end if;
  select x.shop_id, x.kind, x.field, x.suggested_value into r
  from public.reports x where x.id = report and x.status = 'pending' for update;
  if not found then
    return query select 'conflict', null::uuid, false;
    return;
  end if;
  if decision = 'approved' and r.kind = 'correction'
     and r.field in ('name', 'website', 'postal_code', 'description') then
    if r.field = 'name' and char_length(trim(r.suggested_value)) not between 2 and 120 then
      raise exception 'value' using errcode = '22023';
    end if;
    select case r.field when 'name' then s.name when 'website' then s.website
                        when 'postal_code' then s.postal_code else s.description end
    into old_value from public.shops s where s.id = r.shop_id for update;
    begin
      if r.field = 'name' then
        update public.shops s set name = trim(r.suggested_value), updated_at = now()
        where s.id = r.shop_id returning s.name into new_value;
      elsif r.field = 'website' then
        update public.shops s set website = r.suggested_value::public.web_address, updated_at = now()
        where s.id = r.shop_id returning s.website into new_value;
      elsif r.field = 'postal_code' then
        update public.shops s set postal_code = r.suggested_value, updated_at = now()
        where s.id = r.shop_id returning s.postal_code into new_value;
      else
        update public.shops s set description = r.suggested_value, updated_at = now()
        where s.id = r.shop_id returning s.description into new_value;
      end if;
    exception when check_violation then
      raise exception 'value' using errcode = '22023';
    end;
    insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
    values (r.shop_id, r.field, old_value, new_value, report, actor);
    applied := true;
  end if;
  update public.reports x
  set status = decision, decided_at = now(), decided_by = actor, decision_reason = why, internal_note = memo
  where x.id = report;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'report.' || decision::text,
          jsonb_build_object('report', report, 'shop', r.shop_id, 'kind', r.kind, 'field', r.field,
                             'applied', applied, 'reason', why, 'noted', memo is not null));
  return query select 'done', r.shop_id, applied;
end
$$;

grant create on schema public to report_reviewer;
alter function public.staff_reports(uuid, text) owner to report_reviewer;
alter function public.decide_report(uuid, text, uuid, public.report_status, text, text) owner to report_reviewer;
revoke create on schema public from report_reviewer;
grant execute on function
  public.staff_reports(uuid, text),
  public.decide_report(uuid, text, uuid, public.report_status, text, text)
  to atlas_app;
