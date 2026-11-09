-- Ticket 48 (FR-026, D-042): an owner may propose the listing's public business email and phone, so a correction's
-- field gains those two. Postgres uses a new enum value only after the transaction that adds it, so the functions and
-- checks that use them are migration 0018.
--
-- Rollback (a new migration, after 0018's): delete the reports and revisions that use either value, then rebuild the
-- type without them: rename public.report_field to report_field_old, create public.report_field with the six earlier
-- values, alter reports.field and shop_revisions.field to it (`using field::text::public.report_field`), recreate
-- staff_reports and decide_report (0016's, which name the type; 0018's rollback drops propose_owner_edit), and drop
-- report_field_old.
alter type public.report_field add value 'public_email';
alter type public.report_field add value 'public_phone';
