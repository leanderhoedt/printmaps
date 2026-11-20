-- Ticket 104 (migration 0047): the activity table takes a street-tile failure with its kind only, and still nothing
-- else; the earlier events keep their dimensions. Runs as the migration owner inside a transaction.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
select plan(6);

select lives_ok(
  $$ insert into public.activity_counts (day, event, dimension, count) values
       ('2000-01-01', 'map_tiles_failed', 'http', 1),
       ('2000-01-01', 'map_tiles_failed', 'network', 1),
       ('2000-01-01', 'map_tiles_failed', 'other', 1) $$,
  'a tile failure is counted by its kind: http, network or other');
select throws_ok(
  $$ insert into public.activity_counts (day, event, dimension) values ('2000-01-01', 'map_tiles_failed', '') $$,
  '23514', null, 'a tile failure needs its kind');
select throws_ok(
  $$ insert into public.activity_counts (day, event, dimension) values ('2000-01-01', 'map_tiles_failed', '14/8392/5460') $$,
  '23514', null, 'a tile, a place or a URL is never a dimension');
select throws_ok(
  $$ insert into public.activity_counts (day, event, dimension) values ('2000-01-01', 'map_tiles_failed_by', 'http') $$,
  '23514', null, 'an event off the list is refused');
select lives_ok(
  $$ insert into public.activity_counts (day, event, dimension) values ('2000-01-01', 'profile_opened', 'search'),
       ('2000-01-01', 'nomination_submitted', '') $$,
  'the earlier events keep their dimensions');
select throws_ok(
  $$ insert into public.activity_counts (day, event, dimension) values ('2000-01-01', 'profile_opened', 'http') $$,
  '23514', null, 'and only those');

select * from finish();
rollback;
