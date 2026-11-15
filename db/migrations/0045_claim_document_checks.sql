-- Ticket 98 (claim evidence safety; owner 2026-11-15: "unscanned or suspicious PDFs must not be accessible through the
-- normal editor evidence-viewing flow"): each claim document records how it was made safe, and editors open only those
-- that were.
-- - `checked`: 'reencoded' for a JPEG or PNG the app made anew without metadata (content disarm: nothing of the sent
--   file's structure is kept), 'scanned' for a PDF that passed the app's structural check (no scripts, actions,
--   attachments, rich media, XFA, encryption) and a clean malware scan (PDFs are taken only when the owner turns them on,
--   CLAIM_PDF_EVIDENCE, with a scanner configured), 'unchecked' for a document from before this
--   migration that was neither (a PDF kept as sent). `checked_by`: the scanner and its signature version for a scanned
--   PDF; nothing for the others.
-- - An unchecked document is listed for editors as not openable and is never served; it goes with the claim's
--   retention as before.
-- - A document is opened only for its own claim (the editor's link names the claim, and the database checks it), and
--   every opening is audited (`claim.document_opened`: ids only).
--
-- Rollback, in a new migration: recreate 0043's claim_document_add, staff_claim_documents and staff_claim_document_file
-- (with their grants) after dropping this file's versions; drop the two columns.

alter table public.claim_documents
  add column checked text not null default 'unchecked' check (checked in ('reencoded', 'scanned', 'unchecked')),
  add column checked_by text check (char_length(checked_by) between 1 and 200),
  add constraint claim_documents_checked_by check ((checked = 'scanned') = (checked_by is not null));
-- How a document was made safe fits what it is: a scanned one is a PDF, a re-encoded one an image (an unchecked one is
-- a PDF from before this migration).
update public.claim_documents set checked = 'reencoded' where content_type in ('image/jpeg', 'image/png');
alter table public.claim_documents add constraint claim_documents_checked_type check (
  (checked = 'reencoded' and content_type in ('image/jpeg', 'image/png'))
  or (checked in ('scanned', 'unchecked') and content_type = 'application/pdf'));
alter table public.claim_documents alter column checked drop default;

-- The add (0043's), with how the document was made safe: a PDF only as 'scanned', an image only as 'reencoded'.
drop function public.claim_document_add(uuid, text, uuid, text, text, integer, text, text);
create function public.claim_document_add(actor uuid, session_token text, claim uuid, object_key text,
                                          content_type text, bytes integer, sha256 text, file_name text,
                                          checked text, checked_by text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  state public.claim_request_status;
  made uuid;
begin
  perform public.check_account_session(actor, session_token);
  perform pg_advisory_xact_lock(hashtext('public.claim_document_add:' || claim::text));
  select c.user_id, c.status into owner, state from public.claims c where c.id = claim;
  if not found or owner is distinct from actor then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if state <> 'pending' then
    raise exception 'not_pending' using errcode = '22023';
  end if;
  if (select count(*) from public.claim_documents d where d.claim_id = claim) >= 3 then
    raise exception 'full' using errcode = '22023';
  end if;
  if not ((content_type = 'application/pdf' and checked = 'scanned')
          or (content_type in ('image/jpeg', 'image/png') and checked = 'reencoded')) then
    raise exception 'document' using errcode = '22023';
  end if;
  begin
    insert into public.claim_documents (claim_id, object_key, content_type, bytes, sha256, file_name, checked,
                                        checked_by)
    values (claim, object_key, content_type, bytes, sha256, file_name, checked, checked_by)
    returning id into made;
  exception when check_violation or not_null_violation or unique_violation then
    raise exception 'document' using errcode = '22023';
  end;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'claim.document_added',
          jsonb_build_object('claim', claim, 'document', made, 'checked', checked));
  return made;
end
$$;

-- Staff only: a claim's documents, with whether each may be opened.
drop function public.staff_claim_documents(uuid, text, uuid);
create function public.staff_claim_documents(actor uuid, session_token text, claim uuid)
returns table (id uuid, file_name text, content_type text, bytes integer, uploaded_at timestamptz, openable boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  return query select d.id, d.file_name, d.content_type, d.bytes, d.uploaded_at, d.checked <> 'unchecked'
    from public.claim_documents d where d.claim_id = claim order by d.uploaded_at, d.id;
end
$$;

-- Staff only: where a document's file is, for its own claim and only when it was made safe; the opening is audited.
-- P0002 for anything else (another claim's, an unchecked one, a gone one): the same answer.
drop function public.staff_claim_document_file(uuid, text, uuid);
create function public.staff_claim_document_file(actor uuid, session_token text, claim uuid, document uuid)
returns table (object_key text, content_type text)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.check_listing_staff(actor, session_token);
  if not exists (select from public.claim_documents d
                 where d.id = document and d.claim_id = claim and d.checked <> 'unchecked') then
    raise exception 'document' using errcode = 'P0002';
  end if;
  insert into public.audit_events (actor, action, details)
  values (actor::text, 'claim.document_opened', jsonb_build_object('claim', claim, 'document', document));
  return query select d.object_key, d.content_type from public.claim_documents d where d.id = document;
end
$$;

grant create on schema public to claim_requester, claim_reviewer;
alter function public.claim_document_add(uuid, text, uuid, text, text, integer, text, text, text, text)
  owner to claim_requester;
alter function public.staff_claim_documents(uuid, text, uuid) owner to claim_reviewer;
alter function public.staff_claim_document_file(uuid, text, uuid, uuid) owner to claim_reviewer;
revoke create on schema public from claim_requester, claim_reviewer;
revoke execute on function public.claim_document_add(uuid, text, uuid, text, text, integer, text, text, text, text),
  public.staff_claim_documents(uuid, text, uuid), public.staff_claim_document_file(uuid, text, uuid, uuid)
  from public;
grant execute on function public.claim_document_add(uuid, text, uuid, text, text, integer, text, text, text, text),
  public.staff_claim_documents(uuid, text, uuid), public.staff_claim_document_file(uuid, text, uuid, uuid)
  to atlas_app;
