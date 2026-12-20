-- The launch rules (20 Dec 2026, W29): one team per person, 30 players a team, Give up behind a switch. Runs last.
\set QUIET on
set client_min_messages = warning;

-- A new install: the rule on, Give up off. (The other tests switch them the other way.)
update public.app_settings set on_value = true where key = 'one_team_only';
update public.app_settings set on_value = false where key = 'give_up_open';

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9e70000-0000-0000-0000-000000000001', '919301950001', now(), now(), '{"full_name":"Lara Captain"}'),
  ('c9e70000-0000-0000-0000-000000000002', '919301950002', now(), now(), '{"full_name":"Milan Captain"}'),
  ('c9e70000-0000-0000-0000-000000000003', '919301950003', now(), now(), '{"full_name":"Tarun Treasurer"}'),
  ('c9e70000-0000-0000-0000-000000000004', '919301950004', now(), now(), '{"full_name":"Pavan Player"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9e70000-%';

set role authenticated;
select test.login('c9e70000-0000-0000-0000-000000000003');
select public.update_my_profile('Tarun Treasurer', 'tarun@okaxis');
select test.login('c9e70000-0000-0000-0000-000000000004');
select public.update_my_profile('Pavan Player', 'pavan@okaxis');

-- ---- 1. One team per person ----
select test.login('c9e70000-0000-0000-0000-000000000001');
select test.eq(public.one_team_stops_me(), false, 'one team: free to start one');
insert into test.ids select 'lr_a', public.create_team('Lr Team A');
select test.eq(public.one_team_stops_me(), true, 'one team: the slot is used');
select test.expect_error($q$select public.create_team('Lr Second')$q$, 'You already run another team');
select public.add_player(test.id('lr_a'), 'Tarun Treasurer', '9301950003');
select public.add_player(test.id('lr_a'), 'Pavan Player', '9301950004');
select public.add_player(test.id('lr_a'), 'Milan Captain', '9301950002');
select public.set_treasurer(test.id('lr_a'), test.id('Tarun_Treasurer'));

-- Playing in another team is fine; running it isn't.
select test.login('c9e70000-0000-0000-0000-000000000002');
insert into test.ids select 'lr_b', public.create_team('Lr Team B');
select public.add_player(test.id('lr_b'), 'Tarun Treasurer', '9301950003');
select public.add_player(test.id('lr_b'), 'Lara Captain', '9301950001');
select public.add_player(test.id('lr_b'), 'Pavan Player', '9301950004');
select test.expect_error(format($q$select public.set_treasurer(%L, %L)$q$, test.id('lr_b'), test.id('Tarun_Treasurer')),
  'Tarun already runs another team');
select test.expect_error(format($q$select public.transfer_captaincy(%L, %L)$q$, test.id('lr_b'), test.id('Lara_Captain')),
  'Lara already runs another team');
select test.eq((select captain_id from public.teams where id = test.id('lr_b')), test.id('Milan_Captain'), 'one team: refused, nothing changed');

-- A treasurer counts too.
select test.login('c9e70000-0000-0000-0000-000000000003');
select test.expect_error($q$select public.create_team('Lr Tarun XI')$q$, 'You already run another team');

-- Moving within the same team is fine, and handing over frees the old captain.
select test.login('c9e70000-0000-0000-0000-000000000001');
select public.transfer_captaincy(test.id('lr_a'), test.id('Tarun_Treasurer'));
select test.eq((select captain_id from public.teams where id = test.id('lr_a')), test.id('Tarun_Treasurer'), 'one team: treasurer to captain');
select test.eq(public.one_team_stops_me(), false, 'one team: handed over, free again');

-- Closing frees the slot; reopening needs it back.
select test.login('c9e70000-0000-0000-0000-000000000003');
select public.set_treasurer(test.id('lr_a'), test.id('Pavan_Player'));
select public.close_team(test.id('lr_a'));
insert into test.ids select 'lr_c', public.create_team('Lr Team C');
select test.expect_error(format($q$select public.reopen_team(%L)$q$, test.id('lr_a')), 'You already run another team');
select public.close_team(test.id('lr_c'));
select test.login('c9e70000-0000-0000-0000-000000000002');
select public.set_treasurer(test.id('lr_b'), test.id('Pavan_Player'));
select test.login('c9e70000-0000-0000-0000-000000000003');
select test.expect_error(format($q$select public.reopen_team(%L)$q$, test.id('lr_a')), 'Remove him as treasurer first');
select public.set_treasurer(test.id('lr_a'), null);
select public.reopen_team(test.id('lr_a'));
select test.eq((select closed_at from public.teams where id = test.id('lr_a')), null::timestamptz, 'one team: reopened');

-- Other changes to a team still work, and nobody can call the internal check.
select public.rename_team(test.id('lr_a'), 'Lr Team A Two');
select test.expect_error(format($q$select public.runs_open_team(%L, null)$q$, test.id('Pavan_Player')), 'permission denied');
reset role;

-- A ban still hands the team to its treasurer.
select public.hand_over_teams(test.id('Milan_Captain'));
select test.eq((select captain_id from public.teams where id = test.id('lr_b')), test.id('Pavan_Player'), 'one team: hand-over on a ban works');

-- The admin: Make captain goes past the rule, and the exemption ends with it.
update auth.users set last_sign_in_at = now() where id = (select auth_user_id from public.profiles where is_admin limit 1);
insert into test.ids select 'lr_admin_auth', auth_user_id from public.profiles where is_admin limit 1;
set role authenticated;
select test.login(test.id('lr_admin_auth'));
select public.admin_set_captain(test.id('lr_b'), test.id('Tarun_Treasurer'));
select test.eq((select captain_id from public.teams where id = test.id('lr_b')), test.id('Tarun_Treasurer'), 'one team: the admin may');
select test.eq(coalesce(current_setting('cricsplit.admin_roles', true), ''), '', 'one team: exemption over');
select test.eq(public.one_team_stops_me(), false, 'one team: the admin himself is exempt');
insert into test.ids select 'lr_adm1', public.create_team('Lr Admin One');
insert into test.ids select 'lr_adm2', public.create_team('Lr Admin Two');
-- Already over the rule: he keeps both roles and can still run them.
select test.login('c9e70000-0000-0000-0000-000000000003');
select public.rename_team(test.id('lr_b'), 'Lr Team B Two');
select public.set_treasurer(test.id('lr_b'), null);
reset role;

-- Switched off: no limit.
update public.app_settings set on_value = false where key = 'one_team_only';
set role authenticated;
select test.eq(public.one_team_stops_me(), false, 'one team: switch off');
insert into test.ids select 'lr_d', public.create_team('Lr Team D');
reset role;
update public.app_settings set on_value = true where key = 'one_team_only';

-- ---- 2. 30 players a team ----
insert into public.profiles (full_name, phone) select 'Squad Filler', '9193019600' || lpad(i::text, 2, '0') from generate_series(1, 29) i;
insert into public.team_members (team_id, player_id)
  select test.id('lr_d'), id from public.profiles where phone like '9193019600%';
set role authenticated;
select test.login('c9e70000-0000-0000-0000-000000000003');
select test.eq((public.add_player_allowance(test.id('lr_d')) ->> 'team_max')::int, 30, 'limit: 30 by default');
select test.eq((public.add_player_allowance(test.id('lr_d')) ->> 'team_count')::int, 30, 'limit: full');
select test.expect_error(format($q$select public.add_player(%L, 'One More', '9301960099')$q$, test.id('lr_d')), 'already has 30 players');
reset role;
insert into public.team_join_requests (team_id, player_id) values (test.id('lr_d'), test.id('Pavan_Player'));
insert into test.ids select 'lr_req', id from public.team_join_requests where team_id = test.id('lr_d');
set role authenticated;
select test.expect_error(format($q$select public.answer_join_request(%L, true)$q$, test.id('lr_req')), 'already has 30 players');
select test.login(test.id('lr_admin_auth'));
select public.admin_set_team_max_players(test.id('lr_d'), 31);
select test.login('c9e70000-0000-0000-0000-000000000003');
select test.eq(public.answer_join_request(test.id('lr_req'), true), true, 'limit: raised for one team');

-- ---- 3. Give up ----
insert into test.ids select 'lr_m', public.create_match(test.id('lr_d'), current_date, 'Lr Rivals', 'Ground',
  array[test.id('Tarun_Treasurer'), test.id('Pavan_Player')]);
select public.save_expense(null, test.id('lr_m'), 20000, 'ground', null, test.id('Tarun_Treasurer'), 'all', '[]');
select public.finalize_match(test.id('lr_m'));
select test.eq(public.give_up_allowed(), false, 'give up: off');
select test.expect_error(format($q$select public.write_off_dues(%L, %L, 'Left', 'give_up', 'team')$q$, test.id('lr_d'), test.id('Pavan_Player')),
  'Give up is switched off');
-- Leaving the choice out means Give up, so it's refused too.
select test.expect_error(format($q$select public.write_off_dues(%L, %L, 'Left')$q$, test.id('lr_d'), test.id('Pavan_Player')),
  'Give up is switched off');
select test.eq(public.write_off_dues(test.id('lr_d'), test.id('Pavan_Player'), 'Hard month', 'forgive'), 10000::bigint, 'give up off: forgive works');
select test.expect_error($q$select public.admin_set_switch('give_up_open', true)$q$, 'admins only');
select test.login(test.id('lr_admin_auth'));
select public.admin_set_switch('give_up_open', true);
select test.eq(public.give_up_allowed(), true, 'give up: the admin switches it on');
select public.admin_set_switch('one_team_only', false);
reset role;
