-- Ticket 09 / D-042: catalogue numbers are given on first publish and kept; public contact details need a recorded
-- permission and its source. Runs as the migration owner inside a transaction (ported to the Neon schema in ticket 81).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
select plan(8);

insert into public.shops (id, slug, name, place_id, postal_code, location_precision, listing_status, is_demo,
                          public_email, public_phone)
values ('e0000000-0000-4000-8000-000000000001', 'pgtap-profile', 'PgTAP Profile', 'a0000000-0000-4000-8000-000000000001',
        '9000', 'city', 'draft', true, 'hello@pgtap-profile.example', '+32 000 00 00 99');
select is((select catalogue_number from public.shops where slug = 'pgtap-profile'), null, 'a draft takes no number');
select ok(not exists (select 1 from public.shops where listing_status = 'published' and catalogue_number is null),
          'every published listing has a number');

update public.shops set listing_status = 'published' where slug = 'pgtap-profile';
create temporary table first_number as select catalogue_number from public.shops where slug = 'pgtap-profile';
select ok((select catalogue_number from first_number) > (select max(catalogue_number) from public.shops
                                                          where slug <> 'pgtap-profile'),
          'the first publish takes a new number, after every other');
update public.shops set listing_status = 'suppressed' where slug = 'pgtap-profile';
update public.shops set listing_status = 'published' where slug = 'pgtap-profile';
select is((select catalogue_number from public.shops where slug = 'pgtap-profile'),
          (select catalogue_number from first_number), 'a listing published again keeps its number');

select is((select public_email from public.public_shops where slug = 'pgtap-profile'), null,
          'no email without a recorded permission');
update public.shops set contact_permission_on = '2026-10-31' where slug = 'pgtap-profile';
select is((select public_phone from public.public_shops where slug = 'pgtap-profile'), null,
          'no phone with a permission date but no source');
update public.shops set contact_source = 'self_report' where slug = 'pgtap-profile';
select is((select public_email from public.public_shops where slug = 'pgtap-profile'), 'hello@pgtap-profile.example',
          'email with a permission and its source');
select is((select public_phone from public.public_shops where slug = 'pgtap-profile'), '+32 000 00 00 99',
          'phone with a permission and its source');

select * from finish();
rollback;
