-- A treasurer needs a UPI ID (4 Dec 2026). Runs after last_seen_test.sql.
\set QUIET on
set client_min_messages = warning;

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9c00000-0000-0000-0000-000000000001', '919300920001', now(), now(), '{"full_name":"Upi Captain"}'),
  ('c9c00000-0000-0000-0000-000000000002', '919300920002', now(), now(), '{"full_name":"Upi Treasurer"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9c00000-%';

set role authenticated;
select test.login('c9c00000-0000-0000-0000-000000000001');
insert into test.ids select 'team_upi', public.create_team('Upi XI');
select public.add_player(test.id('team_upi'), 'Upi Treasurer', '9300920002');
insert into test.ids select 'Never_Logged', public.add_player(test.id('team_upi'), 'Never Logged', '9300920003');

-- No UPI ID: refused, with words the captain can act on; nothing changes.
select test.expect_error(format($q$select public.set_treasurer(%L, %L)$q$, test.id('team_upi'), test.id('Upi_Treasurer')),
  'Upi hasn''t added a UPI ID yet');
select test.expect_error(format($q$select public.set_treasurer(%L, %L)$q$, test.id('team_upi'), test.id('Never_Logged')),
  'hasn''t added a UPI ID');
select test.eq((select treasurer_id from public.teams where id = test.id('team_upi')), null::uuid, 'treasurer: not set without a UPI ID');

-- He adds one: now he can be made treasurer.
select test.login('c9c00000-0000-0000-0000-000000000002');
select public.update_my_profile('Upi Treasurer', 'upitre@okaxis');
select test.login('c9c00000-0000-0000-0000-000000000001');
select public.set_treasurer(test.id('team_upi'), test.id('Upi_Treasurer'));
select test.eq((select treasurer_id from public.teams where id = test.id('team_upi')), test.id('Upi_Treasurer'), 'treasurer: set once he has a UPI ID');

-- While treasurer he can change his UPI ID but not remove it.
select test.login('c9c00000-0000-0000-0000-000000000002');
select public.update_my_profile('Upi Treasurer', 'upitre@okhdfc');
select test.expect_error($q$select public.update_my_profile('Upi Treasurer', '')$q$, 'treasurer of Upi XI');
select test.expect_error($q$select public.update_my_profile('Upi Treasurer', null)$q$, 'can change it but not remove it');
reset role;
select test.eq((select upi_enc is not null from public.profiles where id = test.id('Upi_Treasurer')), true, 'treasurer: UPI ID kept');
set role authenticated;
-- Saving his name without touching the UPI ID still works.
select public.update_my_profile('Upi Treasurer', 'upitre@okhdfc');

-- Taking the role away is always allowed; then he can remove it.
select test.login('c9c00000-0000-0000-0000-000000000001');
select public.set_treasurer(test.id('team_upi'), null);
select test.login('c9c00000-0000-0000-0000-000000000002');
select public.update_my_profile('Upi Treasurer', '');
reset role;
select test.eq((select upi_enc is null from public.profiles where id = test.id('Upi_Treasurer')), true, 'not treasurer: UPI ID removed');

\echo 'treasurer_upi_test.sql: all checks passed'
