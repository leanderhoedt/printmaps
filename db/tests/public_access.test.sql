-- TEST-SEAMS S4, database part, on the Neon schema (ticket 81, ADR-0008, D-034): what each login role and each owner
-- role may read, write and execute in schemas public and auth. A new grant changes these allowlists on purpose, in the
-- same lane as its review. Everything runs in one transaction that is rolled back. Run: `pnpm test:db`. The catalogue
-- checks compare as bags (every row, any order): the order of text depends on the database's collation, en_US locally
-- and C.UTF-8 on Neon (found on the staging branch, 2026-11-22).
begin;
-- The checks switch roles. On Neon the migration owner is not a superuser, so it takes membership for this
-- transaction only (rolled back).
grant atlas_public to current_user;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
-- pgTAP's own functions for the role-switched checks; rolled back with everything else.
grant usage on schema extensions to atlas_public;
grant execute on all functions in schema extensions to atlas_public;
select plan(17);

select is_empty($$
  select n.nspname || '.' || c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'auth') and c.relkind in ('r', 'p') and not c.relrowsecurity
    and c.relname <> 'schema_migrations' $$,
  'every table in public and auth has row-level security (the migration runner''s own table aside)');

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'v'
    and (pg_get_userbyid(c.relowner) <> case c.relname when 'shop_ranking_source' then 'ranking_reader'
                                                       else 'projection_reader' end
         or not coalesce(c.reloptions @> array['security_barrier=true'], false)) $$,
  'every view is owned by its least-privilege owner and has security_barrier');

select bag_eq($$
  select rolname::text collate "default", row(rolcanlogin, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolinherit,
                             has_schema_privilege(rolname, 'public', 'CREATE'))::text
  from pg_roles where rolname in ('atlas_public', 'atlas_app', 'atlas_auth', 'atlas_operator', 'projection_reader', 'ranking_reader', 'staff_registrar', 'catalogue_importer', 'place_indexer', 'geo_reader', 'gazetteer_loader')
  order by 1 $$,
  $$ values ('atlas_app', '(t,f,f,f,f,f,f)'), ('atlas_auth', '(t,f,f,f,f,f,f)'), ('atlas_operator', '(t,f,f,f,f,f,f)'),
            ('atlas_public', '(t,f,f,f,f,f,f)'), ('catalogue_importer', '(f,f,f,f,f,f,f)'), ('gazetteer_loader', '(t,f,f,f,f,f,f)'),
            ('geo_reader', '(f,f,f,f,f,f,f)'),
            ('place_indexer', '(f,f,f,f,f,f,f)'), ('projection_reader', '(f,f,f,f,f,f,f)'), ('ranking_reader', '(f,f,f,f,f,f,f)'),
            ('staff_registrar', '(f,f,f,f,f,f,f)') $$,
  'the login roles and owner roles have no superuser, BYPASSRLS, CREATEROLE, CREATEDB, inheritance or CREATE in public; owners cannot log in');

select ok(not exists (select from pg_auth_members m join pg_roles r on r.oid = m.member
                      where r.rolname in ('atlas_public', 'atlas_app', 'atlas_auth', 'atlas_operator', 'gazetteer_loader')),
  'no login role is a member of another role');

select bag_eq($$
  select r.role, (n.nspname || '.' || c.relname)::text collate "default", string_agg(a.attname::text, ',' order by a.attname) collate "default"
  from pg_class c join pg_namespace n on n.oid = c.relnamespace and n.nspname in ('public', 'auth')
  join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  cross join (values ('activity_recorder'), ('atlas_public'), ('atlas_app'), ('atlas_auth'), ('atlas_operator'), ('claim_requester'), ('claim_reviewer'), ('listing_publisher'), ('nomination_reviewer'), ('owner_editor'), ('projection_reader'), ('ranking_reader'), ('report_reviewer'), ('retention_purger'), ('data_exporter'), ('duplicate_finder'), ('listing_curator'), ('slug_resolver'), ('capability_keeper'), ('staff_registrar'), ('catalogue_importer'), ('media_keeper'), ('atlas_reporter'), ('place_indexer'), ('geo_reader'), ('gazetteer_loader')) r(role)
  where c.relkind in ('r', 'p', 'v', 'm', 'f') and has_column_privilege(r.role, c.oid, a.attnum, 'SELECT')
  group by 1, 2 order by 1, 2 $$,
  $$ values
    ('activity_recorder', 'public.activity_counts', 'count,day,dimension,event'),
    ('atlas_app', 'public.nomination_requests', 'key_hash,requested_at'),
    ('atlas_app', 'public.role_assignments', 'granted_at,granted_by,role,user_id'),
    ('atlas_app', 'public.shop_memberships', 'granted_at,granted_by,shop_id,user_id'),
    ('atlas_app', 'public.sign_in_requests', 'key_hash,requested_at'),
    ('atlas_app', 'public.staff_factors', 'created_at,id,last_used_step,registered_at,secret_ciphertext,user_id'),
    ('atlas_app', 'public.staff_step_ups', 'factor_id,session_id,user_id,verified_at'),
    ('atlas_app', 'public.submissions', 'created_at,id,name_key,place_id,status'),
    ('atlas_auth', 'auth.account', 'accessToken,accessTokenExpiresAt,accountId,createdAt,id,idToken,password,providerId,refreshToken,refreshTokenExpiresAt,scope,updatedAt,userId'),
    ('atlas_auth', 'auth.session', 'createdAt,expiresAt,id,ipAddress,token,updatedAt,userAgent,userId'),
    ('atlas_auth', 'auth.user', 'createdAt,email,emailVerified,id,image,name,updatedAt'),
    ('atlas_auth', 'auth.verification', 'createdAt,expiresAt,id,identifier,updatedAt,value'),
    ('atlas_operator', 'auth.session', 'userId'),
    ('atlas_operator', 'auth.user', 'email,id'),
    ('atlas_operator', 'public.audit_events', 'action,actor,at,db_role,details,id,subject_user'),
    ('atlas_operator', 'public.countries', 'address_format,calling_code,code,distance_unit,name_en,postal_check,postal_display,postal_key,postal_pattern,publication,publication_set_on,trunk_prefix'),
    ('atlas_operator', 'public.role_assignments', 'granted_at,granted_by,role,user_id'),
    ('atlas_operator', 'public.shop_memberships', 'granted_at,granted_by,shop_id,user_id'),
    ('atlas_operator', 'public.staff_enrolment_codes', 'code_hash,created_at,created_by,expires_at,user_id'),
    ('atlas_operator', 'public.staff_factors', 'id,registered_at,user_id'),
    ('atlas_public', 'public.countries', 'address_format,calling_code,code,distance_unit,name_en,postal_check,postal_display,postal_key,postal_pattern,publication,publication_set_on,trunk_prefix'),
    ('atlas_public', 'public.place_names', 'key,place_id,population,slug'),
    ('atlas_public', 'public.places', 'aliases,country,id,land_area_km2,municipality,name_de,name_en,name_fr,name_nl,official_names,population,postal_codes,province,reference_point,region,region_code,slug,source_id,source_ref'),
    ('atlas_public', 'public.public_shop_capabilities', 'confirmed_at,evidence_level,kind,label,provision,shop_id,sort,source_name,term_id'),
    ('atlas_public', 'public.public_shops', 'catalogue_number,claim_status,claimed_at,country,description,id,is_demo,last_checked_at,last_owner_update_at,location_precision,name,owner_confirmed_at,place_name,place_slug,postal_code,public_email,public_phone,slug,website'),
    ('atlas_public', 'public.sources', 'attribution,id,license,name'),
    ('atlas_public', 'public.taxonomy_groups', 'id,kind,label'),
    ('atlas_public', 'public.taxonomy_terms', 'active,aliases_fr,aliases_nl,definition,group_id,id,kind,label,reviewed_aliases,sort'),
    ('atlas_reporter', 'public.capability_checks', 'checked_at,shop_id,withdrawn_at'),
    ('atlas_reporter', 'public.claims', 'created_at,decided_at,id,shop_id,status'),
    ('atlas_reporter', 'public.media_assets', 'decided_at,id,shop_id,status,uploaded_at'),
    ('atlas_reporter', 'public.reports', 'created_at,decided_at,due_on,id,kind,shop_id,status'),
    ('atlas_reporter', 'public.shop_capabilities', 'shop_id,source_id'),
    ('atlas_reporter', 'public.places', 'country,id'), -- geo-expansion ticket 08: queues and report by country
    ('atlas_reporter', 'public.shops', 'claim_status,created_at,id,import_batch_id,last_checked_at,last_owner_update_at,listing_status,merged_into,name,owner_confirmed_at,place_id,status_changed_at'),
    ('atlas_reporter', 'public.submissions', 'created_at,decided_at,id,place_id,shop_name,status'),
    ('capability_keeper', 'public.capability_checks', 'checked_at,checked_by,evidence_url,id,note,previous_confirmed_at,previous_level,previous_source_id,shop_id,term_id,withdrawn_at,withdrawn_by,withdrawn_reason'),
    ('capability_keeper', 'public.capability_proposals', 'changes,created_at,decided_at,decided_by,decision_reason,id,owner_id,shop_id,status'),
    ('capability_keeper', 'public.shop_capabilities', 'confirmed_at,evidence_level,provision,shop_id,source_id,term_id'),
    ('capability_keeper', 'public.shop_memberships', 'shop_id,user_id'),
    ('capability_keeper', 'public.shops', 'id,last_owner_update_at,name,slug'),
    ('capability_keeper', 'public.taxonomy_terms', 'active,id,kind,label,sort'),
    ('catalogue_importer', 'public.capability_checks', 'shop_id'),
    ('catalogue_importer', 'public.capability_proposals', 'shop_id'),
    ('catalogue_importer', 'public.claims', 'shop_id'),
    ('catalogue_importer', 'public.countries', 'address_format,calling_code,code,distance_unit,name_en,postal_check,postal_display,postal_key,postal_pattern,publication,publication_set_on,trunk_prefix'),
    ('catalogue_importer', 'public.coverage_areas', 'boundary,country'),
    ('catalogue_importer', 'public.erased_details', 'shop_id'),
    ('catalogue_importer', 'public.import_batches', 'created,created_at,created_by,decisions,file_sha256,id,request_key,rollback,rolled_back_at,rolled_back_by,skipped,source_id'),
    ('catalogue_importer', 'public.places', 'aliases,country,id,land_area_km2,municipality,name_de,name_en,name_fr,name_nl,official_names,population,postal_codes,province,reference_point,region,region_code,slug,source_id,source_ref'),
    ('catalogue_importer', 'public.reports', 'shop_id'),
    ('catalogue_importer', 'public.shop_capabilities', 'evidence_level,shop_id,source_id'),
    ('catalogue_importer', 'public.shop_memberships', 'shop_id'),
    ('catalogue_importer', 'public.shop_revisions', 'shop_id'),
    ('catalogue_importer', 'public.shops', 'claim_status,created_at,id,import_batch_id,listing_status,location,location_withheld_at,merged_into,name,place_id,slug,status_changed_at,updated_at,website'),
    ('catalogue_importer', 'public.shop_slugs', 'shop_id,slug'),
    ('catalogue_importer', 'public.sources', 'captured_at,id,license,name'),
    ('catalogue_importer', 'public.submissions', 'hinted_shop_id,shop_id'),
    ('catalogue_importer', 'public.taxonomy_terms', 'active,id'),
    ('claim_requester', 'auth.user', 'email,id'),
    ('claim_requester', 'public.claim_documents', 'bytes,checked,checked_by,claim_id,content_type,file_name,id,object_key,sha256,uploaded_at'),
    ('claim_requester', 'public.claims', 'callback,created_at,decided_at,decision_reason,domain_email,ended_at,id,notes,other_evidence,role,shop_id,status,user_id'),
    ('claim_requester', 'public.shops', 'claim_status,contact_permission_on,contact_source,id,listing_status,name,public_phone,slug,website'),
    ('claim_reviewer', 'auth.user', 'email,id'),
    ('claim_reviewer', 'public.claim_documents', 'bytes,checked,checked_by,claim_id,content_type,file_name,id,object_key,sha256,uploaded_at'),
    ('claim_reviewer', 'public.claims', 'callback,created_at,decided_at,decision_reason,domain_email,ended_at,id,internal_note,notes,other_evidence,override_reason,role,shop_id,status,user_id'),
    ('claim_reviewer', 'public.places', 'id,name_en'),
    ('claim_reviewer', 'public.reports', 'id,owner_id,shop_id,status'),
    ('claim_reviewer', 'public.shop_memberships', 'granted_at,shop_id,user_id'),
    ('claim_reviewer', 'public.shops', 'claim_status,claimed_at,contact_permission_on,contact_source,id,name,place_id,public_phone,slug'),
    ('data_exporter', 'auth.account', 'createdAt,providerId,userId'),
    ('data_exporter', 'auth.session', 'createdAt,expiresAt,ipAddress,userAgent,userId'),
    ('data_exporter', 'auth.user', 'createdAt,email,emailVerified,id,image,name,updatedAt'),
    ('data_exporter', 'auth.verification', 'createdAt,expiresAt,value'),
    ('data_exporter', 'public.account_activity', 'active_at,notice_sent_at,user_id'),
    ('data_exporter', 'public.audit_events', 'action,actor,at,details,subject_user'),
    ('data_exporter', 'public.capability_proposals', 'changes,created_at,decided_at,decision_reason,owner_id,shop_id,status'),
    ('data_exporter', 'public.claim_documents', 'claim_id,content_type,file_name,uploaded_at'),
    ('data_exporter', 'public.claims', 'callback,created_at,decided_at,decision_reason,domain_email,ended_at,id,news_consented_at,notes,other_evidence,role,shop_id,status,updates_consented_at,user_id'),
    ('data_exporter', 'public.consents', 'email,given_at,purpose,submission_id'),
    ('data_exporter', 'public.erased_details', 'erased_at,field,shop_id,value_hash'),
    ('data_exporter', 'public.media_assets', 'allowed_uses,alt_text,attribution,consent,decided_at,file_name,kind,licence,rights_holder,shop_id,status,uploaded_at,uploaded_by'),
    ('data_exporter', 'public.reports', 'created_at,decided_at,decision_reason,details,due_on,evidence_url,field,kind,notice_at,owner_id,requester_email,shop_id,status,suggested_value'),
    ('data_exporter', 'public.role_assignments', 'granted_at,role,user_id'),
    ('data_exporter', 'public.shop_memberships', 'granted_at,shop_id,user_id'),
    ('data_exporter', 'public.shops', 'id,name,public_email,slug'),
    ('data_exporter', 'public.staff_enrolment_codes', 'created_at,expires_at,user_id'),
    ('data_exporter', 'public.staff_factors', 'created_at,registered_at,user_id'),
    ('data_exporter', 'public.staff_step_ups', 'user_id,verified_at'),
    ('data_exporter', 'public.submissions', 'context,created_at,decided_at,decision_reason,id,identification,live_notice_at,shop_name,status,website'),
    ('duplicate_finder', 'public.places', 'country,id,slug'),
    ('duplicate_finder', 'public.public_shops', 'country,id,name,place_slug,slug,website'),
    ('duplicate_finder', 'public.shops', 'id,listing_status,location,name,place_id,postal_code,slug,website'),
    ('duplicate_finder', 'public.submissions', 'id,place_id,shop_id,shop_name,website'),
    ('gazetteer_loader', 'public.countries', 'address_format,calling_code,code,distance_unit,name_en,postal_check,postal_display,postal_key,postal_pattern,publication,publication_set_on,trunk_prefix'),
    ('gazetteer_loader', 'public.coverage_areas', 'boundary,country,source_id'),
    ('gazetteer_loader', 'public.places', 'aliases,country,id,land_area_km2,municipality,name_de,name_en,name_fr,name_nl,official_names,population,postal_codes,province,reference_point,region,region_code,slug,source_id,source_ref'),
    ('gazetteer_loader', 'public.sources', 'acquisition_method,allowed_use,attribution,captured_at,id,license,name,origin_url,source_type,version'),
    ('geo_reader', 'public.coverage_areas', 'boundary,country'),
    ('listing_curator', 'public.claims', 'shop_id,status'),
    ('listing_curator', 'public.reports', 'kind,shop_id,status'),
    ('listing_curator', 'public.shop_capabilities', 'shop_id,term_id'),
    ('listing_curator', 'public.shop_memberships', 'shop_id,user_id'),
    ('listing_curator', 'public.shops', 'archived_at,catalogue_number,claim_status,claimed_at,id,listing_status,merged_into,name,slug,website'),
    ('listing_curator', 'public.shop_slugs', 'retired_at,shop_id,slug'),
    ('listing_publisher', 'auth.session', 'createdAt,expiresAt,id,token,userId'),
    ('listing_publisher', 'public.countries', 'address_format,calling_code,code,distance_unit,name_en,postal_check,postal_display,postal_key,postal_pattern,publication,publication_set_on,trunk_prefix'),
    ('listing_publisher', 'public.places', 'country,id,name_en,source_id'),
    ('listing_publisher', 'public.role_assignments', 'role,user_id'),
    ('listing_publisher', 'public.shops', 'archived_at,id,is_demo,listing_status,location,location_precision,name,place_id,slug,status_changed_at,status_reason,website'),
    ('listing_publisher', 'public.staff_factors', 'id,registered_at'),
    ('listing_publisher', 'public.staff_step_ups', 'factor_id,session_id,user_id'),
    ('media_keeper', 'public.audit_events', 'action,actor,at'),
    ('media_keeper', 'public.media_assets', 'allowed_uses,alt_text,attribution,bytes,consent,content_type,decided_at,decided_by,file_name,height,id,kind,licence,object_key,reason,rights_holder,sha256,shop_id,status,uploaded_at,uploaded_by,width'),
    ('media_keeper', 'public.shop_memberships', 'shop_id,user_id'),
    ('media_keeper', 'public.shops', 'id,import_batch_id,listing_status,name,slug'),
    ('nomination_reviewer', 'public.consents', 'email,purpose,submission_id'),
    ('nomination_reviewer', 'public.countries', 'address_format,calling_code,code,distance_unit,name_en,postal_check,postal_display,postal_key,postal_pattern,publication,publication_set_on,trunk_prefix'),
    ('nomination_reviewer', 'public.places', 'aliases,country,id,land_area_km2,municipality,name_de,name_en,name_fr,name_nl,official_names,population,postal_codes,province,reference_point,region,region_code,slug,source_id,source_ref'),
    ('nomination_reviewer', 'public.shops', 'id,listing_status,name,slug'),
    ('nomination_reviewer', 'public.submissions', 'context,created_at,decided_at,decision_reason,hinted_shop_id,id,identification,internal_note,live_notice_at,name_key,place_id,possible_duplicate_of,shop_id,shop_name,status,website'),
    ('owner_editor', 'auth.user', 'email,id'),
    ('owner_editor', 'public.claims', 'created_at,ended_at,id,shop_id,status,user_id'),
    ('owner_editor', 'public.reports', 'created_at,field,id,owner_id,shop_id,status,suggested_value'),
    ('owner_editor', 'public.shop_memberships', 'shop_id,user_id'),
    ('owner_editor', 'public.places', 'country,id'), -- geo-expansion ticket 06: owner_shops gives the country's code
    ('owner_editor', 'public.shops', 'contact_permission_on,contact_source,description,id,last_owner_update_at,listing_status,name,owner_confirmed_at,place_id,public_email,public_phone,slug,website'),
    ('place_indexer', 'public.place_names', 'key,place_id,population,slug'),
    ('projection_reader', 'public.places', 'aliases,country,id,land_area_km2,municipality,name_de,name_en,name_fr,name_nl,official_names,population,postal_codes,province,reference_point,region,region_code,slug,source_id,source_ref'),
    ('projection_reader', 'public.public_shop_capabilities', 'confirmed_at,evidence_level,kind,label,provision,shop_id,sort,source_name,term_id'),
    ('projection_reader', 'public.public_shops', 'catalogue_number,claim_status,claimed_at,country,description,id,is_demo,last_checked_at,last_owner_update_at,location_precision,name,owner_confirmed_at,place_name,place_slug,postal_code,public_email,public_phone,slug,website'),
    ('projection_reader', 'public.shop_capabilities', 'confirmed_at,evidence_level,provision,shop_id,source_id,term_id'),
    ('projection_reader', 'public.shops', 'catalogue_number,claim_status,claimed_at,contact_permission_on,contact_source,description,id,is_demo,last_checked_at,last_owner_update_at,listing_status,location_precision,name,owner_confirmed_at,place_id,postal_code,public_email,public_phone,slug,website'),
    ('projection_reader', 'public.sources', 'id,name'),
    ('projection_reader', 'public.taxonomy_terms', 'active,aliases_fr,aliases_nl,definition,group_id,id,kind,label,reviewed_aliases,sort'),
    ('ranking_reader', 'public.places', 'aliases,country,id,land_area_km2,municipality,name_de,name_en,name_fr,name_nl,official_names,population,postal_codes,province,reference_point,region,region_code,slug,source_id,source_ref'),
    ('ranking_reader', 'public.shop_capabilities', 'provision,shop_id,term_id'),
    ('ranking_reader', 'public.shop_ranking_source', 'aliases,id,location_precision,name,place_id,published_point'),
    ('ranking_reader', 'public.shops', 'aliases,exact_lat,exact_lng,id,listing_status,location,location_precision,name,place_id'),
    ('ranking_reader', 'public.taxonomy_terms', 'active,id,kind'),
    ('report_reviewer', 'public.audit_events', 'details'),
    ('report_reviewer', 'public.claims', 'decision_reason,internal_note,notes,override_reason,shop_id'),
    ('report_reviewer', 'public.coverage_areas', 'boundary,country'),
    ('report_reviewer', 'public.erased_details', 'erased_at,field,report_id,shop_id,value_hash,words'),
    ('report_reviewer', 'public.countries', 'address_format,calling_code,code,distance_unit,name_en,postal_check,postal_display,postal_key,postal_pattern,publication,publication_set_on,trunk_prefix'),
    ('report_reviewer', 'public.erasure_key', 'id,key'),
    ('report_reviewer', 'public.places', 'aliases,country,id,land_area_km2,municipality,name_de,name_en,name_fr,name_nl,official_names,population,postal_codes,province,reference_point,region,region_code,slug,source_id,source_ref'),
    ('report_reviewer', 'public.privacy_clearances', 'id,reason,reasons,removed_shop,reviewed_at,reviewed_by,subject_shop'),
    ('report_reviewer', 'public.privacy_removals', 'approved_at,approved_by,id,report_id,review_reason,reviewed_at,reviewed_by,shop_id'),
    ('report_reviewer', 'public.reports', 'created_at,decided_at,decision_reason,details,due_on,evidence_url,field,id,internal_note,kind,owner_id,requester_email,shop_id,status,suggested_value,suppressed_at'),
    ('report_reviewer', 'public.shop_memberships', 'shop_id,user_id'),
    ('report_reviewer', 'public.shop_revisions', 'actor,after,before,created_at,field,id,report_id,shop_id'),
    ('report_reviewer', 'public.shops', 'aliases,contact_permission_on,contact_source,description,id,last_owner_update_at,listing_status,location,location_precision,name,place_id,postal_code,public_email,public_phone,slug,status_reason,website'),
    ('report_reviewer', 'public.submissions', 'context,decision_reason,hinted_shop_id,identification,internal_note,possible_duplicate_of,shop_id'),
    ('report_reviewer', 'public.taxonomy_terms', 'aliases_fr,aliases_nl,label'),
    ('retention_purger', 'auth.session', 'expiresAt,userId'),
    ('retention_purger', 'auth.user', 'createdAt,email,emailVerified,id'),
    ('retention_purger', 'auth.verification', 'expiresAt'),
    ('retention_purger', 'public.account_activity', 'active_at,notice_sent_at,user_id'),
    ('retention_purger', 'public.audit_events', 'actor,details,subject_user'),
    ('retention_purger', 'public.claim_documents', 'claim_id,id,object_key'),
    ('retention_purger', 'public.claims', 'decided_at,id,notes'),
    ('retention_purger', 'public.consents', 'submission_id'),
    ('retention_purger', 'public.media_assets', 'object_key,status,uploaded_at'),
    ('retention_purger', 'public.nomination_requests', 'requested_at'),
    ('retention_purger', 'public.reports', 'decided_at,notice_at,owner_id,requester_email,status'),
    ('retention_purger', 'public.role_assignments', 'granted_by,user_id'),
    ('retention_purger', 'public.shop_memberships', 'granted_by,shop_id,user_id'),
    ('retention_purger', 'public.sign_in_requests', 'requested_at'),
    ('retention_purger', 'public.staff_enrolment_codes', 'created_by,expires_at'),
    ('retention_purger', 'public.submissions', 'decided_at,id,live_notice_at,status'),
    ('slug_resolver', 'public.shops', 'catalogue_number,id,listing_status,merged_into,slug'),
    ('slug_resolver', 'public.shop_slugs', 'retired_at,shop_id,slug'),
    ('staff_registrar', 'public.staff_enrolment_codes', 'code_hash,expires_at,user_id'),
    ('staff_registrar', 'public.staff_factors', 'id,registered_at,user_id') $$,
  'each role reads exactly its allowlisted columns');

select bag_eq($$
  select r.role, (n.nspname || '.' || c.relname)::text collate "default", string_agg(p.priv, ',' order by p.priv)
  from pg_class c join pg_namespace n on n.oid = c.relnamespace and n.nspname in ('public', 'auth')
  cross join (values ('activity_recorder'), ('atlas_public'), ('atlas_app'), ('atlas_auth'), ('atlas_operator'), ('claim_requester'), ('claim_reviewer'), ('listing_publisher'), ('nomination_reviewer'), ('owner_editor'), ('projection_reader'), ('ranking_reader'), ('report_reviewer'), ('retention_purger'), ('data_exporter'), ('duplicate_finder'), ('listing_curator'), ('slug_resolver'), ('capability_keeper'), ('staff_registrar'), ('catalogue_importer'), ('media_keeper'), ('atlas_reporter'), ('place_indexer'), ('geo_reader'), ('gazetteer_loader')) r(role)
  cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p(priv)
  where c.relkind in ('r', 'p', 'v') and pg_get_userbyid(c.relowner) <> r.role
    and case when p.priv in ('INSERT', 'UPDATE', 'REFERENCES') then has_any_column_privilege(r.role, c.oid, p.priv)
             else has_table_privilege(r.role, c.oid, p.priv) end
  group by 1, 2 order by 1, 2 $$,
  $$ values
    ('activity_recorder', 'public.activity_counts', 'INSERT,UPDATE'),
    ('atlas_app', 'public.audit_events', 'INSERT'),
    ('atlas_app', 'public.consents', 'INSERT'),
    ('atlas_app', 'public.nomination_requests', 'DELETE,INSERT'),
    ('atlas_app', 'public.reports', 'INSERT'),
    ('atlas_app', 'public.sign_in_requests', 'DELETE,INSERT'),
    ('atlas_app', 'public.staff_factors', 'DELETE,INSERT,UPDATE'),
    ('atlas_app', 'public.staff_step_ups', 'DELETE,INSERT,UPDATE'),
    ('atlas_app', 'public.submissions', 'INSERT'),
    ('atlas_auth', 'auth.session', 'DELETE,INSERT,UPDATE'),
    ('atlas_auth', 'auth.user', 'INSERT,UPDATE'),
    ('atlas_auth', 'auth.verification', 'DELETE,INSERT'),
    ('atlas_operator', 'auth.session', 'DELETE'),
    ('atlas_operator', 'public.audit_events', 'INSERT'),
    ('atlas_operator', 'public.countries', 'UPDATE'),
    ('atlas_operator', 'public.role_assignments', 'DELETE,INSERT'),
    ('atlas_operator', 'public.shop_memberships', 'DELETE,INSERT'),
    ('atlas_operator', 'public.staff_enrolment_codes', 'DELETE,INSERT,UPDATE'),
    ('atlas_operator', 'public.staff_factors', 'DELETE'),
    ('capability_keeper', 'public.audit_events', 'INSERT'),
    ('capability_keeper', 'public.capability_checks', 'INSERT,UPDATE'),
    ('capability_keeper', 'public.capability_proposals', 'DELETE,INSERT,UPDATE'),
    ('capability_keeper', 'public.shop_capabilities', 'DELETE,INSERT,UPDATE'),
    ('capability_keeper', 'public.shop_revisions', 'INSERT'),
    ('capability_keeper', 'public.shops', 'UPDATE'),
    ('catalogue_importer', 'public.audit_events', 'INSERT'),
    ('catalogue_importer', 'public.import_batches', 'INSERT,UPDATE'),
    ('catalogue_importer', 'public.shop_capabilities', 'INSERT'),
    ('catalogue_importer', 'public.shops', 'DELETE,INSERT,UPDATE'),
    ('catalogue_importer', 'public.sources', 'INSERT'),
    ('claim_requester', 'public.audit_events', 'INSERT'),
    ('claim_requester', 'public.claim_documents', 'INSERT'),
    ('claim_requester', 'public.claims', 'INSERT'),
    ('claim_reviewer', 'public.audit_events', 'INSERT'),
    ('claim_reviewer', 'public.claims', 'UPDATE'),
    ('claim_reviewer', 'public.reports', 'UPDATE'),
    ('claim_reviewer', 'public.shop_memberships', 'DELETE,INSERT'),
    ('claim_reviewer', 'public.shops', 'UPDATE'),
    ('data_exporter', 'public.audit_events', 'INSERT'),
    ('gazetteer_loader', 'public.coverage_areas', 'DELETE,INSERT'),
    ('gazetteer_loader', 'public.places', 'DELETE,INSERT,UPDATE'),
    ('gazetteer_loader', 'public.sources', 'DELETE,INSERT,UPDATE'),
    ('listing_curator', 'public.audit_events', 'INSERT'),
    ('listing_curator', 'public.shop_capabilities', 'UPDATE'),
    ('listing_curator', 'public.shop_memberships', 'DELETE,UPDATE'),
    ('listing_curator', 'public.shop_revisions', 'INSERT'),
    ('listing_curator', 'public.shops', 'UPDATE'),
    ('listing_curator', 'public.shop_slugs', 'DELETE,INSERT'),
    ('listing_publisher', 'public.audit_events', 'INSERT'),
    ('listing_publisher', 'public.shops', 'UPDATE'),
    ('media_keeper', 'public.audit_events', 'INSERT'),
    ('media_keeper', 'public.media_assets', 'DELETE,INSERT,UPDATE'),
    ('nomination_reviewer', 'public.audit_events', 'INSERT'),
    ('nomination_reviewer', 'public.shops', 'INSERT'),
    ('nomination_reviewer', 'public.submissions', 'UPDATE'),
    ('owner_editor', 'public.audit_events', 'INSERT'),
    ('owner_editor', 'public.reports', 'INSERT,UPDATE'),
    ('owner_editor', 'public.shops', 'UPDATE'),
    ('place_indexer', 'public.place_names', 'DELETE,INSERT,UPDATE'),
    ('report_reviewer', 'public.audit_events', 'INSERT,UPDATE'),
    ('report_reviewer', 'public.claims', 'UPDATE'),
    ('report_reviewer', 'public.erased_details', 'INSERT'),
    ('report_reviewer', 'public.privacy_clearances', 'INSERT,UPDATE'),
    ('report_reviewer', 'public.privacy_removals', 'INSERT,UPDATE'),
    ('report_reviewer', 'public.reports', 'UPDATE'),
    ('report_reviewer', 'public.shop_revisions', 'INSERT,UPDATE'),
    ('report_reviewer', 'public.shops', 'UPDATE'),
    ('report_reviewer', 'public.submissions', 'UPDATE'),
    ('retention_purger', 'auth.session', 'DELETE'),
    ('retention_purger', 'auth.user', 'DELETE'),
    ('retention_purger', 'auth.verification', 'DELETE'),
    ('retention_purger', 'public.account_activity', 'INSERT,UPDATE'),
    ('retention_purger', 'public.audit_events', 'INSERT,UPDATE'),
    ('retention_purger', 'public.claim_documents', 'DELETE'),
    ('retention_purger', 'public.claims', 'UPDATE'),
    ('retention_purger', 'public.consents', 'DELETE'),
    ('retention_purger', 'public.media_assets', 'DELETE'),
    ('retention_purger', 'public.nomination_requests', 'DELETE'),
    ('retention_purger', 'public.reports', 'UPDATE'),
    ('retention_purger', 'public.role_assignments', 'UPDATE'),
    ('retention_purger', 'public.shop_memberships', 'UPDATE'),
    ('retention_purger', 'public.sign_in_requests', 'DELETE'),
    ('retention_purger', 'public.staff_enrolment_codes', 'DELETE,UPDATE'),
    ('retention_purger', 'public.submissions', 'DELETE'),
    ('staff_registrar', 'public.audit_events', 'INSERT'),
    ('staff_registrar', 'public.staff_enrolment_codes', 'DELETE'),
    ('staff_registrar', 'public.staff_factors', 'UPDATE') $$,
  'each role writes exactly its allowlisted tables (no TRUNCATE, REFERENCES or TRIGGER for anyone)');

select bag_eq($$
  select r.role, p.oid::regprocedure::text collate "default" from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  cross join (values ('atlas_public'), ('atlas_app'), ('atlas_auth'), ('atlas_operator'), ('staff_registrar'), ('gazetteer_loader')) r(role)
  where n.nspname = 'public' and has_function_privilege(r.role, p.oid, 'EXECUTE') order by 1, 2 $$,
  $$ values
    ('atlas_app', 'archive_listing(uuid,text,uuid,text)'),
    ('atlas_app', 'change_listing_precision(uuid,text,uuid,location_precision,location_precision,text)'),
    ('atlas_app', 'change_listing_status(uuid,text,uuid,listing_status,listing_status,text)'),
    ('atlas_app', 'check_capability(uuid,text,uuid,text,provision,text,text)'),
    ('atlas_app', 'claim_document_add(uuid,text,uuid,text,text,integer,text,text,text,text)'),
    ('atlas_app', 'claim_document_check(uuid,text,uuid)'),
    ('atlas_app', 'claim_document_orphans(text[])'),
    ('atlas_app', 'claim_documents_purge(timestamp with time zone)'),
    ('atlas_app', 'clear_privacy_match(uuid,text,uuid,uuid,text)'),
    ('atlas_app', 'confirm_owner_details(uuid,text,uuid)'),
    ('atlas_app', 'decide_capability_proposal(uuid,text,uuid,report_status,text)'),
    ('atlas_app', 'decide_claim(uuid,text,uuid,claim_request_status,text,text,text)'),
    ('atlas_app', 'decide_nomination(uuid,text,uuid,submission_status,text,text)'),
    ('atlas_app', 'decide_report(uuid,text,uuid,report_status,text,text,text,text,boolean)'),
    ('atlas_app', 'duplicate_candidates(uuid,text,text,text,uuid,text,double precision,double precision)'),
    ('atlas_app', 'end_ownership(uuid,text,uuid,uuid,text)'),
    ('atlas_app', 'hide_for_removal(uuid,text,uuid,text)'),
    ('atlas_app', 'import_apply(uuid,text,jsonb,text,jsonb,jsonb,text)'),
    ('atlas_app', 'import_check(uuid,text,jsonb)'),
    ('atlas_app', 'listing_warnings(uuid,text,uuid,text)'),
    ('atlas_app', 'import_file_matches(uuid,text,jsonb)'),
    ('atlas_app', 'import_rollback(uuid,text,uuid,text)'),
    ('atlas_app', 'listing_media(uuid,text,uuid)'),
    ('atlas_app', 'listing_privacy_flag(uuid,text,uuid)'),
    ('atlas_app', 'listing_privacy_matches(uuid,text,uuid)'),
    ('atlas_app', 'listing_privacy_state(uuid,text,uuid)'),
    ('atlas_app', 'media_add(uuid,text,uuid,media_kind,text,text,integer,integer,integer,text,text,text,text,text,text,text,text[])'),
    ('atlas_app', 'media_decide(uuid,text,uuid,media_status,text)'),
    ('atlas_app', 'media_file(uuid,text,uuid)'),
    ('atlas_app', 'media_orphans(text[])'),
    ('atlas_app', 'media_purge(timestamp with time zone)'),
    ('atlas_app', 'media_take_down(uuid,text,uuid)'),
    ('atlas_app', 'media_upload_check(uuid,text,uuid)'),
    ('atlas_app', 'media_withdraw(uuid,text,uuid)'),
    ('atlas_app', 'merge_listing(uuid,text,uuid,listing_status,text,text)'),
    ('atlas_app', 'nomination_duplicates(uuid,text,uuid)'),
    ('atlas_app', 'nomination_live_notices(uuid,text,uuid)'),
    ('atlas_app', 'own_claim_documents(uuid,text,uuid)'),
    ('atlas_app', 'own_claim(uuid,text,uuid)'),
    ('atlas_app', 'owner_capabilities(uuid,text,uuid)'),
    ('atlas_app', 'owner_capability_proposal(uuid,text,uuid)'),
    ('atlas_app', 'owner_claims(uuid,text)'),
    ('atlas_app', 'owner_shops(uuid,text)'),
    ('atlas_app', 'owns_shop(uuid,text,uuid)'),
    ('atlas_app', 'personal_data_export(uuid,text,text)'),
    ('atlas_app', 'propose_capabilities(uuid,text,uuid,jsonb)'),
    ('atlas_app', 'propose_owner_edit(uuid,text,uuid,report_field,text)'),
    ('atlas_app', 'record_activity(text,text)'),
    ('atlas_app', 'register_staff_factor(uuid,text,uuid)'),
    ('atlas_app', 'removal_notice(uuid,text,uuid)'),
    ('atlas_app', 'rename_listing(uuid,text,uuid,text,text,text)'),
    ('atlas_app', 'request_claim(uuid,text,uuid,claim_role,boolean,boolean,boolean,text,boolean,boolean)'),
    ('atlas_app', 'request_removal(uuid,text,uuid,text)'),
    ('atlas_app', 'retention_noticed(uuid,timestamp with time zone)'),
    ('atlas_app', 'retention_notices(timestamp with time zone)'),
    ('atlas_app', 'retention_purge(timestamp with time zone)'),
    ('atlas_app', 'review_republication(uuid,text,uuid,text)'),
    ('atlas_app', 'setup_code_hash(text)'),
    ('atlas_app', 'setup_code_valid(uuid,text)'),
    ('atlas_app', 'staff_activity(uuid,text,date)'),
    ('atlas_app', 'staff_capabilities(uuid,text,uuid)'),
    ('atlas_app', 'staff_capability_proposals(uuid,text)'),
    ('atlas_app', 'staff_claim_document_file(uuid,text,uuid,uuid)'),
    ('atlas_app', 'staff_claim_documents(uuid,text,uuid)'),
    ('atlas_app', 'staff_claims(uuid,text)'),
    ('atlas_app', 'staff_import_batches(uuid,text)'),
    ('atlas_app', 'staff_listings(uuid,text)'),
    ('atlas_app', 'staff_media_queue(uuid,text)'),
    ('atlas_app', 'staff_nominations(uuid,text)'),
    ('atlas_app', 'staff_owners(uuid,text,uuid)'),
    ('atlas_app', 'staff_reports(uuid,text)'),
    ('atlas_app', 'staff_record_countries(uuid,text,uuid[])'),
    ('atlas_app', 'staff_report(uuid,text,text)'),
    ('atlas_app', 'staff_stale_queue(uuid,text,text)'),
    ('atlas_app', 'take_nomination_slot(text)'),
    ('atlas_app', 'take_sign_in_slot(text,text)'),
    ('atlas_app', 'transfer_ownership(uuid,text,uuid,uuid,text,text)'),
    ('atlas_app', 'unclaim_shop(uuid,text,uuid)'),
    ('atlas_app', 'withdraw_capability_check(uuid,text,uuid,text,text)'),
    ('atlas_operator', 'forget_actor(text)'),
    ('atlas_operator', 'setup_code_hash(text)'),
    ('gazetteer_loader', 'postal_fits(text,countries)'),
    ('atlas_public', 'country_at(double precision,double precision)'),
    ('atlas_public', 'duplicate_hint(text,text,uuid)'),
    ('atlas_public', 'lookup_places(text[],text[],text,text)'),
    ('atlas_public', 'place_key(text)'),
    ('atlas_public', 'place_point(text)'),
    ('atlas_public', 'place_regions()'),
    ('atlas_public', 'place_within(text[],text,text,text,text)'),
    ('atlas_public', 'public_media_file(text)'),
    ('atlas_public', 'public_share_media(uuid)'),
    ('atlas_public', 'public_shop_media(uuid)'),
    ('atlas_public', 'resolve_listing_slug(text)'),
    ('atlas_public', 'search_scope_counts(text,integer[],text[],text[],text[],text[],boolean,text,text[])'),
    ('atlas_public', 'search_shops(text,integer,integer,boolean,double precision,text,uuid,double precision[],text[],text[],text[],text[],boolean,text,boolean,integer,text[])'),
    ('atlas_public', 'search_view_city_level(double precision[],text[],text[],text[],text[],boolean,text,text[])'),
    ('atlas_public', 'shop_marker(uuid)'),
    ('staff_registrar', 'register_staff_factor(uuid,text,uuid)'),
    ('staff_registrar', 'setup_code_hash(text)'),
    ('staff_registrar', 'setup_code_valid(uuid,text)') $$,
  'each login role, the registrar and the gazetteer loader execute exactly their allowlisted functions in public');

select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  join pg_roles r on r.oid = p.proowner
  where n.nspname in ('public', 'auth') and p.prosecdef and (r.rolbypassrls or r.rolsuper) $$,
  'no security definer function belongs to a role that bypasses RLS');

select bag_eq($$
  select a.attname::text collate "default" from pg_attribute a
  where a.attrelid = 'auth."user"'::regclass and a.attnum > 0 and not a.attisdropped
    and has_column_privilege('atlas_auth', a.attrelid, a.attnum, 'UPDATE') order by 1 $$,
  $$ values ('emailVerified'), ('updatedAt') $$,
  'Better Auth''s role may not change an account''s id or address (no takeover by a changed email)');

-- What Supabase's security advisor checked (ticket 86): every function of ours fixes its search path, so no caller can
-- slip objects into a schema it reads.
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'auth')
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') $$,
  'every function in public and auth fixes its search_path (extensions aside)');

-- Every non-published status, with a capability, stays out of both projections.
insert into public.shops (id, slug, name, place_id, location_precision, listing_status, is_demo)
select ('e0000000-0000-4000-8000-00000000000' || n)::uuid, 'tap-' || s, 'Tap ' || s,
       'a0000000-0000-4000-8000-000000000001', 'exact', s::public.listing_status, true
from unnest(array['draft', 'pending', 'suppressed', 'archived']) with ordinality as u(s, n);
insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, confirmed_at)
select id, 'digital', 'in_house', 'owner_declared', '2026-10-01' from public.shops where slug like 'tap-%';
set local role atlas_public;
select is_empty($$ select slug from public.public_shops where slug like 'tap-%' $$,
  'atlas_public: no draft, pending, suppressed or archived shop in public_shops');
select is_empty($$ select c.shop_id from public.public_shop_capabilities c
                   where c.shop_id::text like 'e0000000-%' $$,
  'atlas_public: no capability of an unpublished shop in public_shop_capabilities');
select throws_ok($$ select location from public.shops $$, '42501', null,
  'atlas_public cannot read the listing table, its stored points included');
reset role;

-- Defence in depth: a projection written without the published filter, or one selecting the stored point, still
-- cannot publish more than projection_reader may read.
grant create on schema public to projection_reader;
create view public.tap_unfiltered with (security_barrier = true) as select slug from public.shops;
create view public.tap_location as select location from public.shops;
alter view public.tap_unfiltered owner to projection_reader;
alter view public.tap_location owner to projection_reader;
grant select on public.tap_unfiltered, public.tap_location to atlas_public;
create temporary table tap_published as select slug from public.shops where listing_status = 'published';
grant select on tap_published to atlas_public;
set local role atlas_public;
select results_eq($$ select slug from public.tap_unfiltered order by slug $$,
  $$ select slug from tap_published order by slug $$,
  'a projection without the published filter still shows published shops only');
select throws_ok($$ select location from public.tap_location $$, '42501', null,
  'a projection cannot publish the stored point');
reset role;

-- Default privileges: an object a later migration creates starts closed.
create table public.tap_probe (id int);
create function public.tap_probe_fn() returns int language sql as 'select 1';
select ok(
  not exists (select from (values ('atlas_public'), ('atlas_app'), ('atlas_operator')) r(role)
              where has_table_privilege(r.role, 'public.tap_probe', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
                 or has_function_privilege(r.role, 'public.tap_probe_fn()', 'EXECUTE')),
  'a new table or function grants nothing to the login roles');

-- D-064 (ticket 95): imports store no email or phone until its conditions are built; the importer cannot write them.
select ok(
  not exists (select from (values ('public_email'), ('public_phone'), ('contact_source')) c(col)
              where has_column_privilege('catalogue_importer', 'public.shops', c.col, 'INSERT')),
  'the importer cannot write contact details');

select * from finish();
rollback;
