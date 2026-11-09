-- Ticket 47 (FR-052.2): a report may be a removal or privacy request. Postgres uses a new enum value only after the
-- transaction that adds it, so the columns, checks and functions that use it are migration 0021.
--
-- Rollback (a new migration, after 0021's): delete the removal_privacy reports, then rebuild public.report_kind without
-- the value (rename it to report_kind_old, create report_kind with 'correction' and 'report_problem', alter
-- reports.kind to it with `using kind::text::public.report_kind`, recreate staff_reports as before 0021, drop
-- report_kind_old).
alter type public.report_kind add value 'removal_privacy';
