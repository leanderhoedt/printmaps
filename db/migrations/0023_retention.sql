-- Ticket 61 (FR-051, docs/05 retention; TEST-SEAMS S9; spec §8 scenario 14): personal data is kept only as long as
-- docs/operations/RETENTION.md says, then removed or pseudonymised by one idempotent job. retention_purge(at) removes
-- exactly what has expired at `at` and returns counts only (plus the listings whose owners it released, for the caller
-- to refresh their pages, never logged); `at` defaults to the database's clock and may be earlier (the tests' injected
-- clock) but never later, so no caller can expire data early. The row policies repeat each limit against now(), so even
-- a wrong WHERE clause could not reach a row that has not expired. Each class, its period and its column are in
-- RETENTION.md.
--
-- Inactive owner accounts: account_activity keeps each account's last activity (a trigger on new and refreshed
-- sessions: Better Auth slides a session forward on use, so a visitor who stays signed in counts as active) and when
-- the inactivity notice went (the database's clock, never the caller's). The app sends the notice to the accounts
-- retention_notices() names (23 months without activity), records it with retention_noticed, and 30 days later, with no
-- activity since, retention_purge forgets the account: each membership is released as an editor's ending would (the
-- label goes with the last owner), the account and what cascades from it are deleted, and every audit event naming it
-- is rewritten to one fresh pseudonym, so the trail survives and no longer names the account. Staff accounts are never
-- purged for inactivity, nor an account with an open request of its own. forget_actor does the same for an operator's
-- label (`pnpm roles forget-actor`) when a staff member leaves (ticket 10's hand-off).
--
-- The functions run as retention_purger (no login), with a row policy and column grant per table it touches. The app
-- (the scheduled route) may run the job's three; the operator forget_actor; the public role none.
--
-- Rollback: drop the trigger, the seven functions and account_activity, the policies and grants below, and the column
-- reports.notice_at; restore 0021's removal_notice and reports_removal, in a new migration. Purged data stays purged.

do $$
begin
  if not exists (select from pg_roles where rolname = 'retention_purger') then
    create role retention_purger nologin noinherit;
  end if;
end
$$;
grant retention_purger to current_user;
grant usage on schema auth to retention_purger;

create table public.account_activity (
  user_id uuid primary key references auth."user" (id) on delete cascade,
  active_at timestamptz not null,
  notice_sent_at timestamptz
);
alter table public.account_activity enable row level security;
create policy "retention keeps account activity" on public.account_activity for all to retention_purger
  using (true) with check (true);
grant select, insert, update on public.account_activity to retention_purger;
insert into public.account_activity (user_id, active_at)
select u.id, coalesce((select max(greatest(s."createdAt", s."updatedAt")) from auth.session s where s."userId" = u.id),
                      u."createdAt")
from auth."user" u;

-- A new or refreshed session is activity: it dates the account and cancels a pending inactivity notice.
create function public.record_activity_from_session() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.account_activity (user_id, active_at)
  values (new."userId", greatest(new."createdAt", new."updatedAt"))
  on conflict (user_id) do update
    set active_at = greatest(public.account_activity.active_at, excluded.active_at), notice_sent_at = null;
  return null;
end
$$;
create trigger session_records_activity after insert or update of "expiresAt" on auth.session
  for each row execute function public.record_activity_from_session();

-- A removal or privacy requester's address is kept 30 days after the last notice (FR-051): removal_notice, which the
-- decision and every resend call to get the address, dates the attempt, and gives no address once it is gone.
alter table public.reports add column notice_at timestamptz;
alter table public.reports drop constraint reports_removal;
alter table public.reports add constraint reports_removal
  check (kind <> 'removal_privacy'
         or (field is null and (requester_email is not null or status <> 'pending') and due_on is not null
             and char_length(details) >= 10));
grant update (notice_at) on public.reports to report_reviewer;
create or replace function public.removal_notice(actor uuid, session_token text, report uuid)
returns table (email text, shop_name text, status public.report_status, reason text)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query
    with noticed as (
      update public.reports r set notice_at = now()
      where r.id = report and r.kind = 'removal_privacy' and r.status <> 'pending' and r.requester_email is not null
      returning r.requester_email, r.shop_id, r.status, r.decision_reason
    )
    select n.requester_email, s.name, n.status, n.decision_reason
    from noticed n join public.shops s on s.id = n.shop_id;
end
$$;

-- What retention_purger reads, deletes and rewrites, table by table; each delete policy holds its own limit.
create policy "retention reads accounts" on auth."user" for select to retention_purger using (true);
create policy "retention deletes accounts" on auth."user" for delete to retention_purger using (true);
grant select (id, email, "emailVerified", "createdAt"), delete on auth."user" to retention_purger;
create policy "retention reads sessions" on auth.session for select to retention_purger using (true);
create policy "retention deletes expired sessions" on auth.session for delete to retention_purger
  using ("expiresAt" < now());
grant select ("userId", "expiresAt"), delete on auth.session to retention_purger;
create policy "retention reads sign-in tokens" on auth.verification for select to retention_purger using (true);
create policy "retention deletes expired sign-in tokens" on auth.verification for delete to retention_purger
  using ("expiresAt" < now());
grant select ("expiresAt"), delete on auth.verification to retention_purger;
create policy "retention reads sign-in limits" on public.sign_in_requests for select to retention_purger using (true);
create policy "retention deletes old sign-in limits" on public.sign_in_requests for delete to retention_purger
  using (requested_at < now() - interval '1 hour');
grant select (requested_at), delete on public.sign_in_requests to retention_purger;
create policy "retention reads nomination limits" on public.nomination_requests for select to retention_purger
  using (true);
create policy "retention deletes old nomination limits" on public.nomination_requests for delete to retention_purger
  using (requested_at < now() - interval '1 hour');
grant select (requested_at), delete on public.nomination_requests to retention_purger;
create policy "retention reads set-up codes" on public.staff_enrolment_codes for select to retention_purger using (true);
create policy "retention deletes expired set-up codes" on public.staff_enrolment_codes for delete to retention_purger
  using (expires_at < now());
create policy "retention forgets code issuers" on public.staff_enrolment_codes for update to retention_purger
  using (true) with check (created_by like 'forgotten:%');
grant select (expires_at, created_by), update (created_by), delete on public.staff_enrolment_codes to retention_purger;
create policy "retention reads submissions" on public.submissions for select to retention_purger using (true);
create policy "retention deletes old rejected submissions" on public.submissions for delete to retention_purger
  using (status = 'rejected' and decided_at < now() - interval '180 days');
grant select (id, status, decided_at, live_notice_at), delete on public.submissions to retention_purger;
create policy "retention reads consents" on public.consents for select to retention_purger using (true);
create policy "retention deletes consents" on public.consents for delete to retention_purger using (true);
grant select (submission_id), delete on public.consents to retention_purger;
create policy "retention reads requests" on public.reports for select to retention_purger using (true);
create policy "retention forgets requester addresses" on public.reports for update to retention_purger
  using (requester_email is not null and status <> 'pending') with check (requester_email is null);
grant select (owner_id, status, decided_at, notice_at, requester_email), update (requester_email)
  on public.reports to retention_purger;
create policy "retention reads claims" on public.claims for select to retention_purger using (true);
create policy "retention forgets claim notes" on public.claims for update to retention_purger
  using (notes is not null and decided_at < now() - interval '90 days') with check (notes is null);
grant select (decided_at, notes), update (notes) on public.claims to retention_purger;
create policy "retention reads roles" on public.role_assignments for select to retention_purger using (true);
create policy "retention forgets role issuers" on public.role_assignments for update to retention_purger
  using (true) with check (granted_by like 'forgotten:%');
grant select (user_id, granted_by), update (granted_by) on public.role_assignments to retention_purger;
create policy "retention reads memberships" on public.shop_memberships for select to retention_purger using (true);
create policy "retention forgets membership issuers" on public.shop_memberships for update to retention_purger
  using (true) with check (granted_by like 'forgotten:%');
grant select (shop_id, user_id, granted_by), update (granted_by) on public.shop_memberships to retention_purger;
create policy "retention reads audit events" on public.audit_events for select to retention_purger using (true);
create policy "retention pseudonymises audit events" on public.audit_events for update to retention_purger
  using (true) with check (true);
-- The membership and role audit trigger writes as the role that changes them: forget_actor's issuer rewrite does.
create policy "retention writes audit events" on public.audit_events for insert to retention_purger with check (true);
grant select (actor, subject_user, details), update (actor, subject_user, details),
      insert (actor, action, subject_user, details) on public.audit_events to retention_purger;
grant execute on function public.release_membership(uuid, uuid, text) to retention_purger;

-- Accounts with no staff role and no activity for 23 months that have had no notice yet: where the app sends the
-- inactivity notice, and the day the account goes unless its owner signs in.
create function public.retention_notices(at timestamptz default now())
returns table (user_id uuid, email text, deletion_on date)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email, (now() + interval '30 days')::date
  from auth."user" u left join public.account_activity a on a.user_id = u.id
  where at <= now() and u."emailVerified"
    and coalesce(a.active_at, u."createdAt") < at - interval '23 months'
    and a.notice_sent_at is null
    and not exists (select from public.role_assignments r where r.user_id = u.id)
  order by u.id
$$;

-- Records that the notice went now, for an account still due one at `at`. False when it was active meanwhile.
create function public.retention_noticed(account uuid, at timestamptz default now()) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if at > now() then
    raise exception 'clock ahead' using errcode = '22023';
  end if;
  insert into public.account_activity as a (user_id, active_at, notice_sent_at)
  select u.id, u."createdAt", now() from auth."user" u
  where u.id = account and u."createdAt" < at - interval '23 months'
  on conflict (user_id) do update set notice_sent_at = now()
    where a.notice_sent_at is null and a.active_at < at - interval '23 months';
  return found;
end
$$;

-- Deletes one account and pseudonymises the audit trail that names it; returns the listings it no longer manages. The
-- memberships go first, through the shared release step (the claim label), whose actor must be an account id: the nil
-- uuid, which no account has, stands for this job.
create function public.forget_account(account uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  pseudonym uuid := gen_random_uuid();
  released uuid[] := array(select m.shop_id from public.shop_memberships m where m.user_id = account);
  listing uuid;
begin
  foreach listing in array released loop
    perform public.release_membership(listing, account, '00000000-0000-0000-0000-000000000000');
  end loop;
  delete from auth."user" u where u.id = account;
  update public.audit_events e
  set actor = case when e.actor = account::text then 'forgotten:' || pseudonym else e.actor end,
      subject_user = case when e.subject_user = account then pseudonym else e.subject_user end,
      details = case when strpos(e.details::text, account::text) > 0
                     then replace(e.details::text, account::text, pseudonym::text)::jsonb else e.details end
  where e.actor = account::text or e.subject_user = account or strpos(e.details::text, account::text) > 0;
  return released;
end
$$;

-- An operator's label (`pnpm roles`, ROLES_ACTOR) out of every record that keeps it: audit actors and the issuers of
-- roles, memberships and set-up codes, including the rows the issuer rewrite itself audits. Returns the rows changed.
create function public.forget_actor(label text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  pseudonym text := 'forgotten:' || gen_random_uuid();
  n bigint := 0;
  m bigint;
begin
  -- Never a system label, a database role (the audit trigger's fallback actor), an account id or a pseudonym.
  if label is null or label in ('', 'public', 'seed', 'retention', 'operator') or label like 'forgotten:%'
     or label ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or exists (select from pg_catalog.pg_roles r where r.rolname = label) then
    raise exception 'not an operator label' using errcode = '22023';
  end if;
  perform set_config('app.actor', pseudonym, true);
  update public.role_assignments r set granted_by = pseudonym where r.granted_by = label;
  get diagnostics m = row_count; n := n + m;
  update public.shop_memberships s set granted_by = pseudonym where s.granted_by = label;
  get diagnostics m = row_count; n := n + m;
  update public.staff_enrolment_codes c set created_by = pseudonym where c.created_by = label;
  get diagnostics m = row_count; n := n + m;
  update public.audit_events e
  set actor = case when e.actor = label then pseudonym else e.actor end,
      details = case when e.details #>> '{before,granted_by}' = label
                     then jsonb_set(e.details, '{before,granted_by}', to_jsonb(pseudonym)) else e.details end
  where e.actor = label or e.details #>> '{before,granted_by}' = label;
  get diagnostics m = row_count; n := n + m;
  return n;
end
$$;

-- Everything expired at `at`, removed or pseudonymised; returns how many rows each data class lost (counts only) and,
-- for inactive accounts, the listings released. A second run at the same `at` changes nothing.
create function public.retention_purge(at timestamptz default now())
returns table (data_class text, removed bigint, listings uuid[])
language plpgsql security definer set search_path = '' as $$
declare
  n bigint;
  account uuid;
  released uuid[] := '{}';
begin
  if at > now() then
    raise exception 'clock ahead' using errcode = '22023';
  end if;
  listings := null;

  -- The rate limits look back one hour (0001), so a fingerprint is useless after it.
  delete from public.sign_in_requests r where r.requested_at < at - interval '1 hour';
  get diagnostics n = row_count;
  data_class := 'abuse_fingerprints'; removed := n;
  delete from public.nomination_requests r where r.requested_at < at - interval '1 hour';
  get diagnostics n = row_count;
  removed := removed + n;
  return next;

  delete from auth.verification v where v."expiresAt" < at;
  get diagnostics n = row_count;
  data_class := 'sign_in_tokens'; removed := n; return next;

  delete from auth.session s where s."expiresAt" < at;
  get diagnostics n = row_count;
  data_class := 'expired_sessions'; removed := n; return next;

  delete from public.staff_enrolment_codes c where c.expires_at < at;
  get diagnostics n = row_count;
  data_class := 'setup_codes'; removed := n; return next;

  data_class := 'unconfirmed_accounts'; removed := 0;
  for account in
    select u.id from auth."user" u
    where not u."emailVerified" and u."createdAt" < at - interval '24 hours'
      and not exists (select from auth.session s where s."userId" = u.id)
      and not exists (select from public.role_assignments r where r.user_id = u.id)
      and not exists (select from public.shop_memberships m where m.user_id = u.id)
  loop
    perform public.forget_account(account);
    removed := removed + 1;
  end loop;
  return next;

  -- The visitor hears back once: a rejection at the decision, an approval when the listing goes live. Without that
  -- notice, an approved nomination's address goes when the nomination itself would (180 days).
  delete from public.consents c using public.submissions s
  where s.id = c.submission_id and (
    (s.status = 'rejected' and s.decided_at < at - interval '30 days')
    or (s.status = 'approved' and s.live_notice_at < at - interval '30 days')
    or (s.status = 'approved' and s.live_notice_at is null and s.decided_at < at - interval '180 days'));
  get diagnostics n = row_count;
  data_class := 'nomination_addresses'; removed := n; return next;

  delete from public.submissions s where s.status = 'rejected' and s.decided_at < at - interval '180 days';
  get diagnostics n = row_count;
  data_class := 'rejected_submissions'; removed := n; return next;

  update public.reports r set requester_email = null
  where r.requester_email is not null and r.status <> 'pending'
    and greatest(r.decided_at, r.notice_at) < at - interval '30 days';
  get diagnostics n = row_count;
  data_class := 'requester_addresses'; removed := n; return next;

  update public.claims c set notes = null
  where c.notes is not null and c.decided_at < at - interval '90 days';
  get diagnostics n = row_count;
  data_class := 'claim_evidence'; removed := n; return next;

  data_class := 'inactive_accounts'; removed := 0;
  for account in
    select a.user_id from public.account_activity a
    where a.notice_sent_at < at - interval '30 days' and a.active_at < a.notice_sent_at
      and not exists (select from public.role_assignments r where r.user_id = a.user_id)
      and not exists (select from public.reports r where r.owner_id = a.user_id and r.status = 'pending')
  loop
    released := released || public.forget_account(account);
    removed := removed + 1;
  end loop;
  listings := released;
  return next;
end
$$;

grant create on schema public to retention_purger;
alter function public.record_activity_from_session() owner to retention_purger;
alter function public.retention_notices(timestamptz) owner to retention_purger;
alter function public.retention_noticed(uuid, timestamptz) owner to retention_purger;
alter function public.forget_account(uuid) owner to retention_purger;
alter function public.forget_actor(text) owner to retention_purger;
alter function public.retention_purge(timestamptz) owner to retention_purger;
revoke create on schema public from retention_purger;
revoke execute on function public.forget_account(uuid), public.record_activity_from_session() from public;
grant execute on function
  public.retention_notices(timestamptz),
  public.retention_noticed(uuid, timestamptz),
  public.retention_purge(timestamptz)
  to atlas_app;
grant execute on function public.forget_actor(text) to atlas_operator;
