-- Ticket 59 (FR-052.6, docs/05 "Data subject and business rights"; TEST-SEAMS S9): an admin answers an access request.
-- personal_data_export(actor, token, address) returns, as one JSON document, everything the atlas keeps that is linked to
-- that email address: the account (name, address, verification, dates), its sign-in methods (never tokens or passwords),
-- sessions (with their IP address and browser), pending sign-in links (dates only), activity, roles, the second factor's
-- dates and checks (never its secret), set-up codes (dates only), the listings it manages and those showing the address
-- as their public email, its claims (with the claimant's own notes and consents), its proposals and requests, removal
-- or privacy requests sent from that address, nominations with their update address and the nominator's own text, the
-- notices sent, and the audit trail naming the account (actions and times only: an event's details can name other
-- people). Left out: the rate-limit fingerprints (keyed hashes, kept an hour, not linkable to an address without the
-- server's key). Staff
-- notes about a claim or request (`internal_note`, `override_reason`) and the deciding editor stay out: they are about
-- the decision, and a legal reviewer may decide otherwise (D-010).
--
-- Admins only (FR-052.6 "an admin export"), after the staff check (a stepped-up session). Each export writes an audit
-- event naming the account it found, if any, never the address. It runs as data_exporter (no login), with a row
-- policy and column grant per table it reads.
--
-- Rollback, in a new migration: drop personal_data_export, the policies and grants below, and the role.

do $$
begin
  if not exists (select from pg_roles where rolname = 'data_exporter') then
    create role data_exporter nologin noinherit;
  end if;
end
$$;
grant data_exporter to current_user;
grant usage on schema auth to data_exporter;
grant execute on function public.check_listing_staff(uuid, text) to data_exporter;

create policy "data exporter reads accounts" on auth."user" for select to data_exporter using (true);
grant select (id, email, name, image, "emailVerified", "createdAt", "updatedAt") on auth."user" to data_exporter;
create policy "data exporter reads sign-in links" on auth.verification for select to data_exporter using (true);
grant select (value, "createdAt", "expiresAt") on auth.verification to data_exporter;
create policy "data exporter reads step-ups" on public.staff_step_ups for select to data_exporter using (true);
grant select (user_id, verified_at) on public.staff_step_ups to data_exporter;
create policy "data exporter reads set-up codes" on public.staff_enrolment_codes for select to data_exporter
  using (true);
grant select (user_id, created_at, expires_at) on public.staff_enrolment_codes to data_exporter;
create policy "data exporter reads sign-in methods" on auth.account for select to data_exporter using (true);
grant select ("userId", "providerId", "createdAt") on auth.account to data_exporter;
create policy "data exporter reads sessions" on auth.session for select to data_exporter using (true);
grant select ("userId", "createdAt", "expiresAt", "ipAddress", "userAgent") on auth.session to data_exporter;
create policy "data exporter reads activity" on public.account_activity for select to data_exporter using (true);
grant select (user_id, active_at, notice_sent_at) on public.account_activity to data_exporter;
create policy "data exporter reads roles" on public.role_assignments for select to data_exporter using (true);
grant select (user_id, role, granted_at) on public.role_assignments to data_exporter;
create policy "data exporter reads factors" on public.staff_factors for select to data_exporter using (true);
grant select (user_id, created_at, registered_at) on public.staff_factors to data_exporter;
create policy "data exporter reads memberships" on public.shop_memberships for select to data_exporter using (true);
grant select (shop_id, user_id, granted_at) on public.shop_memberships to data_exporter;
create policy "data exporter reads listings" on public.shops for select to data_exporter using (true);
grant select (id, name, slug, public_email) on public.shops to data_exporter;
create policy "data exporter reads claims" on public.claims for select to data_exporter using (true);
grant select (shop_id, user_id, role, status, domain_email, callback, other_evidence, notes, updates_consented_at,
              news_consented_at, created_at, decided_at, decision_reason, ended_at)
  on public.claims to data_exporter;
create policy "data exporter reads requests" on public.reports for select to data_exporter using (true);
grant select (shop_id, owner_id, requester_email, kind, field, suggested_value, evidence_url, details, status, due_on,
              created_at, decided_at, decision_reason, notice_at)
  on public.reports to data_exporter;
create policy "data exporter reads consents" on public.consents for select to data_exporter using (true);
grant select (submission_id, purpose, email, given_at) on public.consents to data_exporter;
create policy "data exporter reads nominations" on public.submissions for select to data_exporter using (true);
grant select (id, shop_name, website, identification, context, status, created_at, decided_at, decision_reason,
              live_notice_at)
  on public.submissions to data_exporter;
create policy "data exporter reads the trail" on public.audit_events for select to data_exporter using (true);
create policy "data exporter audits exports" on public.audit_events for insert to data_exporter with check (true);
grant select (at, actor, action, subject_user, details), insert (actor, action, subject_user, details)
  on public.audit_events to data_exporter;

-- Raises 42501 for anyone but a stepped-up admin, 22023 for something that is not an email address.
create function public.personal_data_export(actor uuid, session_token text, address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := lower(trim(address));
  account uuid;
  export jsonb;
begin
  perform public.check_listing_staff(actor, session_token);
  if not exists (select from public.role_assignments r where r.user_id = actor and r.role = 'admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if wanted is null or char_length(wanted) > 254 or wanted !~ '^[^@\s]+@[^@\s]+\.[^@\s.]+$' then
    raise exception 'address' using errcode = '22023';
  end if;
  select u.id into account from auth."user" u where lower(u.email) = wanted;

  export := jsonb_build_object(
    'exported_at', now(),
    'email_address', wanted,
    'account', (
      select jsonb_build_object('name', u.name, 'email', u.email, 'image', u.image, 'email_verified', u."emailVerified",
                                'created_at', u."createdAt", 'updated_at', u."updatedAt")
      from auth."user" u where u.id = account),
    'sign_in_methods', coalesce((
      select jsonb_agg(jsonb_build_object('method', a."providerId", 'added_at', a."createdAt") order by a."createdAt")
      from auth.account a where a."userId" = account), '[]'),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object('started_at', s."createdAt", 'expires_at', s."expiresAt",
                                          'ip_address', s."ipAddress", 'browser', s."userAgent")
                       order by s."createdAt")
      from auth.session s where s."userId" = account), '[]'),
    'activity', (
      select jsonb_build_object('last_active_at', a.active_at, 'inactivity_notice_sent_at', a.notice_sent_at)
      from public.account_activity a where a.user_id = account),
    'roles', coalesce((
      select jsonb_agg(jsonb_build_object('role', r.role, 'granted_at', r.granted_at) order by r.granted_at)
      from public.role_assignments r where r.user_id = account), '[]'),
    -- Sign-in links still waiting for this address: when made and until when (never the link itself).
    'pending_sign_in_links', coalesce((
      select jsonb_agg(jsonb_build_object('sent_at', v."createdAt", 'expires_at', v."expiresAt") order by v."createdAt")
      from auth.verification v where strpos(lower(v.value), wanted) > 0), '[]'),
    'second_factor', (
      select jsonb_build_object('added_at', f.created_at, 'registered_at', f.registered_at)
      from public.staff_factors f where f.user_id = account),
    'second_factor_checks', coalesce((
      select jsonb_agg(u.verified_at order by u.verified_at) from public.staff_step_ups u where u.user_id = account), '[]'),
    'setup_codes', coalesce((
      select jsonb_agg(jsonb_build_object('issued_at', c.created_at, 'expires_at', c.expires_at) order by c.created_at)
      from public.staff_enrolment_codes c where c.user_id = account), '[]'),
    'listings_managed', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'slug', s.slug, 'since', m.granted_at)
                       order by m.granted_at)
      from public.shop_memberships m join public.shops s on s.id = m.shop_id where m.user_id = account), '[]'),
    'claims', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'role', c.role, 'status', c.status,
                                          'evidence_domain_email', c.domain_email, 'evidence_callback', c.callback,
                                          'evidence_other', c.other_evidence, 'notes', c.notes,
                                          'updates_consented_at', c.updates_consented_at,
                                          'news_consented_at', c.news_consented_at, 'requested_at', c.created_at,
                                          'decided_at', c.decided_at, 'decision_reason', c.decision_reason,
                                          'ended_at', c.ended_at)
                       order by c.created_at)
      from public.claims c join public.shops s on s.id = c.shop_id where c.user_id = account), '[]'),
    'owner_requests', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'kind', r.kind, 'field', r.field,
                                          'proposed_value', r.suggested_value, 'details', r.details,
                                          'status', r.status, 'due_on', r.due_on, 'sent_at', r.created_at,
                                          'decided_at', r.decided_at, 'decision_reason', r.decision_reason,
                                          'notice_sent_at', r.notice_at)
                       order by r.created_at)
      from public.reports r join public.shops s on s.id = r.shop_id where r.owner_id = account), '[]'),
    'removal_and_privacy_requests', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'detail', r.field, 'details', r.details,
                                          'evidence', r.evidence_url, 'status', r.status, 'due_on', r.due_on,
                                          'sent_at', r.created_at, 'decided_at', r.decided_at,
                                          'decision_reason', r.decision_reason, 'notice_sent_at', r.notice_at)
                       order by r.created_at)
      from public.reports r join public.shops s on s.id = r.shop_id
      where lower(r.requester_email) = wanted and r.owner_id is distinct from account), '[]'),
    -- A listing that shows this address as its public email (a sole trader's address is personal data, docs/05).
    'listings_showing_this_address', coalesce((
      select jsonb_agg(jsonb_build_object('listing', s.name, 'slug', s.slug, 'field', 'public_email') order by s.name)
      from public.shops s where lower(s.public_email) = wanted), '[]'),
    'nomination_update_addresses', coalesce((
      select jsonb_agg(jsonb_build_object('suggested_shop', n.shop_name, 'website', n.website,
                                          'how_to_identify_it', n.identification, 'context', n.context,
                                          'purpose', c.purpose, 'given_at', c.given_at, 'status', n.status,
                                          'suggested_at', n.created_at, 'decided_at', n.decided_at,
                                          'decision_reason', n.decision_reason, 'listed_notice_at', n.live_notice_at)
                       order by c.given_at)
      from public.consents c join public.submissions n on n.id = c.submission_id
      where lower(c.email) = wanted), '[]'),
    'audit_trail', coalesce((
      select jsonb_agg(jsonb_build_object('action', e.action, 'at', e.at) order by e.at)
      from public.audit_events e
      where e.actor = account::text or e.subject_user = account or strpos(e.details::text, account::text) > 0), '[]'));

  insert into public.audit_events (actor, action, subject_user, details)
  values (actor::text, 'privacy.exported', account, jsonb_build_object('account_found', account is not null));
  return export;
end
$$;

grant create on schema public to data_exporter;
alter function public.personal_data_export(uuid, text, text) owner to data_exporter;
revoke create on schema public from data_exporter;
grant execute on function public.personal_data_export(uuid, text, text) to atlas_app;
