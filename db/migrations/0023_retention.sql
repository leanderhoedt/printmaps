-- Ticket 61 (FR-051, docs/05 retention; TEST-SEAMS S9; spec §8 scenario 14): personal data is kept only as long as
-- docs/operations/RETENTION.md says, then removed or pseudonymised by one idempotent job. retention_purge(at) removes
-- exactly what has expired at `at` and returns counts only; `at` may be earlier than now (the tests' injected clock) but
-- never later, so no caller can expire data early. Each class, its period and its column are in RETENTION.md.
--
-- Inactive owner accounts: account_activity keeps each account's last sign-in (a trigger on new sessions, because
-- expired sessions are purged) and when the inactivity notice went. The app sends the notice to the accounts
-- retention_notices(at) names (23 months without signing in), records it with retention_noticed, and 30 days later,
-- without a sign-in since, retention_purge forgets the account: each membership is released as an editor's ending would
-- (the label goes with the last owner), the account and its sessions, claims and proposals are deleted, and every audit
-- event naming it is rewritten to one fresh pseudonym, so the trail survives and no longer links to anyone. Staff
-- accounts are never purged for inactivity (the operator manages them, docs/ROLES.md).
--
-- The functions run as retention_purger (no login), with a row policy and column grant per table it touches. The app
-- (the scheduled route) may run the three; the public role none.
--
-- Rollback: drop the trigger, the five functions and account_activity, the policies and grants below, and the column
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
  signed_in_at timestamptz not null,
  notice_sent_at timestamptz
);
alter table public.account_activity enable row level security;
create policy "retention keeps account activity" on public.account_activity for all to retention_purger
  using (true) with check (true);
grant select, insert, update on public.account_activity to retention_purger;
insert into public.account_activity (user_id, signed_in_at)
select u.id, coalesce((select max(s."createdAt") from auth.session s where s."userId" = u.id), u."createdAt")
from auth."user" u;

-- A new session is a sign-in: it dates the account's activity and cancels a pending inactivity notice.
create function public.record_sign_in() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.account_activity (user_id, signed_in_at) values (new."userId", new."createdAt")
  on conflict (user_id) do update
    set signed_in_at = greatest(public.account_activity.signed_in_at, excluded.signed_in_at), notice_sent_at = null;
  return null;
end
$$;
create trigger session_records_sign_in after insert on auth.session
  for each row execute function public.record_sign_in();

-- A removal or privacy requester's address is kept 30 days after the last notice (FR-051): removal_notice, which the
-- decision and every resend read before sending, dates it, and gives no address once it is gone.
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
  update public.reports r set notice_at = now()
  where r.id = report and r.kind = 'removal_privacy' and r.status <> 'pending' and r.requester_email is not null;
  return query
    select r.requester_email, s.name, r.status, r.decision_reason
    from public.reports r join public.shops s on s.id = r.shop_id
    where r.id = report and r.kind = 'removal_privacy' and r.status <> 'pending' and r.requester_email is not null;
end
$$;

-- What retention_purger reads, deletes and rewrites, table by table.
create policy "retention reads accounts" on auth."user" for select to retention_purger using (true);
create policy "retention deletes accounts" on auth."user" for delete to retention_purger using (true);
grant select (id, email, "emailVerified", "createdAt"), delete on auth."user" to retention_purger;
create policy "retention reads sessions" on auth.session for select to retention_purger using (true);
create policy "retention deletes sessions" on auth.session for delete to retention_purger using (true);
grant select ("userId", "expiresAt"), delete on auth.session to retention_purger;
create policy "retention reads sign-in tokens" on auth.verification for select to retention_purger using (true);
create policy "retention deletes sign-in tokens" on auth.verification for delete to retention_purger using (true);
grant select ("expiresAt"), delete on auth.verification to retention_purger;
create policy "retention reads sign-in limits" on public.sign_in_requests for select to retention_purger using (true);
create policy "retention deletes sign-in limits" on public.sign_in_requests for delete to retention_purger using (true);
grant select (requested_at), delete on public.sign_in_requests to retention_purger;
create policy "retention reads nomination limits" on public.nomination_requests for select to retention_purger
  using (true);
create policy "retention deletes nomination limits" on public.nomination_requests for delete to retention_purger
  using (true);
grant select (requested_at), delete on public.nomination_requests to retention_purger;
create policy "retention reads set-up codes" on public.staff_enrolment_codes for select to retention_purger using (true);
create policy "retention deletes set-up codes" on public.staff_enrolment_codes for delete to retention_purger
  using (true);
grant select (expires_at), delete on public.staff_enrolment_codes to retention_purger;
create policy "retention reads submissions" on public.submissions for select to retention_purger using (true);
create policy "retention deletes rejected submissions" on public.submissions for delete to retention_purger
  using (status = 'rejected');
grant select (id, status, decided_at, live_notice_at), delete on public.submissions to retention_purger;
create policy "retention reads consents" on public.consents for select to retention_purger using (true);
create policy "retention deletes consents" on public.consents for delete to retention_purger using (true);
grant select (submission_id), delete on public.consents to retention_purger;
create policy "retention reads requests" on public.reports for select to retention_purger using (true);
create policy "retention forgets requester addresses" on public.reports for update to retention_purger
  using (requester_email is not null) with check (requester_email is null);
grant select (id, status, decided_at, notice_at, requester_email), update (requester_email)
  on public.reports to retention_purger;
create policy "retention reads claims" on public.claims for select to retention_purger using (true);
create policy "retention forgets claim notes" on public.claims for update to retention_purger
  using (notes is not null) with check (notes is null);
grant select (id, decided_at, notes), update (notes) on public.claims to retention_purger;
create policy "retention reads roles" on public.role_assignments for select to retention_purger using (true);
grant select (user_id) on public.role_assignments to retention_purger;
create policy "retention reads memberships" on public.shop_memberships for select to retention_purger using (true);
grant select (shop_id, user_id) on public.shop_memberships to retention_purger;
create policy "retention reads audit events" on public.audit_events for select to retention_purger using (true);
create policy "retention pseudonymises audit events" on public.audit_events for update to retention_purger
  using (true) with check (true);
create policy "retention writes audit events" on public.audit_events for insert to retention_purger with check (true);
grant select (actor, subject_user, details), update (actor, subject_user, details),
      insert (actor, action, subject_user, details) on public.audit_events to retention_purger;
grant execute on function public.release_membership(uuid, uuid, text) to retention_purger;

-- Accounts with no staff role whose last sign-in (or creation, without one) is more than 23 months before `at` and
-- that have had no notice yet: where the app sends the inactivity notice.
create function public.retention_notices(at timestamptz)
returns table (user_id uuid, email text, last_sign_in timestamptz)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email, coalesce(a.signed_in_at, u."createdAt")
  from auth."user" u left join public.account_activity a on a.user_id = u.id
  where at <= now() and u."emailVerified"
    and coalesce(a.signed_in_at, u."createdAt") < at - interval '23 months'
    and a.notice_sent_at is null
    and not exists (select from public.role_assignments r where r.user_id = u.id)
  order by u.id
$$;

-- Records that the notice went at `at`, for an account still due one. False when it signed in meanwhile.
create function public.retention_noticed(account uuid, at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if at > now() then
    raise exception 'clock ahead' using errcode = '22023';
  end if;
  insert into public.account_activity as a (user_id, signed_in_at, notice_sent_at)
  select u.id, u."createdAt", at from auth."user" u
  where u.id = account and u."createdAt" < at - interval '23 months'
  on conflict (user_id) do update set notice_sent_at = excluded.notice_sent_at
    where a.notice_sent_at is null and a.signed_in_at < at - interval '23 months';
  return found;
end
$$;

-- Deletes one account and pseudonymises the audit trail that names it. The memberships go first, through the shared
-- release step (claim label, waiting proposals, ended claims). Its actor must be an account id, so the job acts as the
-- nil uuid, which no account has: "the retention job" in the trail.
create function public.forget_account(account uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  pseudonym uuid := gen_random_uuid();
  listing uuid;
begin
  for listing in select m.shop_id from public.shop_memberships m where m.user_id = account loop
    perform public.release_membership(listing, account, '00000000-0000-0000-0000-000000000000');
  end loop;
  perform set_config('app.actor', 'retention', true);
  delete from auth."user" u where u.id = account;
  update public.audit_events e
  set actor = case when e.actor = account::text then 'forgotten:' || pseudonym else e.actor end,
      subject_user = case when e.subject_user = account then pseudonym else e.subject_user end,
      details = case when strpos(e.details::text, account::text) > 0
                     then replace(e.details::text, account::text, pseudonym::text)::jsonb else e.details end
  where e.actor = account::text or e.subject_user = account or strpos(e.details::text, account::text) > 0;
end
$$;

-- Everything expired at `at`, removed or pseudonymised; returns how many rows each data class lost (counts only). A
-- second run at the same `at` changes nothing.
create function public.retention_purge(at timestamptz) returns table (data_class text, removed bigint)
language plpgsql security definer set search_path = '' as $$
declare
  n bigint;
  account uuid;
begin
  if at > now() then
    raise exception 'clock ahead' using errcode = '22023';
  end if;
  perform set_config('app.actor', 'retention', true);

  delete from public.sign_in_requests r where r.requested_at < at - interval '24 hours';
  get diagnostics n = row_count;
  data_class := 'abuse_fingerprints'; removed := n;
  delete from public.nomination_requests r where r.requested_at < at - interval '24 hours';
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

  delete from public.consents c using public.submissions s
  where s.id = c.submission_id and s.status <> 'pending'
    and greatest(s.decided_at, s.live_notice_at) < at - interval '30 days';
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
    where a.notice_sent_at < at - interval '30 days' and a.signed_in_at < a.notice_sent_at
      and not exists (select from public.role_assignments r where r.user_id = a.user_id)
  loop
    perform public.forget_account(account);
    removed := removed + 1;
  end loop;
  return next;
end
$$;

grant create on schema public to retention_purger;
alter function public.record_sign_in() owner to retention_purger;
alter function public.retention_notices(timestamptz) owner to retention_purger;
alter function public.retention_noticed(uuid, timestamptz) owner to retention_purger;
alter function public.forget_account(uuid) owner to retention_purger;
alter function public.retention_purge(timestamptz) owner to retention_purger;
revoke create on schema public from retention_purger;
revoke execute on function public.forget_account(uuid), public.record_sign_in() from public;
grant execute on function
  public.retention_notices(timestamptz),
  public.retention_noticed(uuid, timestamptz),
  public.retention_purge(timestamptz)
  to atlas_app;
