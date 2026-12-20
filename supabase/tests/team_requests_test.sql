-- Team requests (20 Dec 2026, W30): asking to start a team, the admin's three answers, one team per approval. Runs last.
\set QUIET on
set client_min_messages = warning;

update public.app_settings set on_value = false where key = 'teams_open';
update public.app_settings set on_value = true where key = 'one_team_only';

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9e80000-0000-0000-0000-000000000001', '919301970001', now(), now(), '{"full_name":"Asha Asker"}'),
  ('c9e80000-0000-0000-0000-000000000002', '919301970002', now(), now(), '{"full_name":"Bala Asker"}'),
  ('c9e80000-0000-0000-0000-000000000003', '919301970003', now(), now(), '{"full_name":"Chetan Asker"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9e80000-%';
insert into test.ids select 'tr_admin', auth_user_id from public.profiles where is_admin limit 1;
update auth.users set last_sign_in_at = now() where id = test.id('tr_admin');

-- ---- Asking ----
set role authenticated;
select test.login('c9e80000-0000-0000-0000-000000000001');
select test.eq(public.my_team_start() ->> 'problem', 'Finish setting up your account first, then ask to start a team', 'ask: set up first');
reset role;
update public.profiles set history_consent_at = now() where auth_user_id::text like 'c9e80000-%';
set role authenticated;
select test.eq(public.my_team_start() ->> 'state', 'none', 'ask: nothing yet');
select test.eq(public.my_team_start() ->> 'problem', null, 'ask: allowed');
select test.expect_error($q$select public.create_team('Tr Early XI')$q$, 'New teams start by request');
select test.expect_error($q$select public.ask_to_start_team('Bad <b>', 'Delhi', 11, 'friend')$q$, 'English letters');
select test.expect_error($q$select public.ask_to_start_team('Tr Hawks', '  ', 11, 'friend')$q$, 'Enter your city');
select test.expect_error($q$select public.ask_to_start_team('Tr Hawks', 'www.spam.com', 11, 'friend')$q$, 'Web links');
select test.expect_error($q$select public.ask_to_start_team('Tr Hawks', 'Delhi', 1, 'friend')$q$, 'at least 2');
select test.expect_error($q$select public.ask_to_start_team('Tr Hawks', 'Delhi', 31, 'friend')$q$, 'up to 30 players');
select test.expect_error($q$select public.admin_set_default_team_max(40)$q$, 'admins only');
select test.expect_error($q$select * from public.app_numbers$q$, 'permission denied');
select test.expect_error($q$select public.ask_to_start_team('Tr Hawks', 'Delhi', 11, 'tv')$q$, 'how you heard');
select test.eq(public.ask_to_start_team('  Tr   Hawks ', 'New Delhi', 15, 'friend'), 'pending', 'ask: sent');
select test.eq(public.ask_to_start_team('Tr Other', 'Delhi', 15, 'friend'), 'pending', 'ask: a second tap sends nothing new');
select test.eq(public.my_team_start() ->> 'team_name', 'Tr Hawks', 'ask: shows what was sent');
select test.expect_error($q$select public.create_team('Tr Hawks')$q$, 'New teams start by request');

-- Nobody reads the table, the internal checks or the admin's list.
select test.expect_error($q$select * from public.team_start_requests$q$, 'permission denied');
select test.expect_error(format($q$select public.team_start_problem(%L)$q$, test.id('Bala_Asker')), 'permission denied');
select test.expect_error($q$select * from public.admin_team_requests('open')$q$, 'admins only');
reset role;
insert into test.ids select 'tr_1', id from public.team_start_requests where player_id = test.id('Asha_Asker');
select test.eq((select count(*)::int from public.team_start_requests where player_id = test.id('Asha_Asker')), 1, 'ask: one row');
select test.eq((select title from public.notifications where kind = 'team_request' order by created_at desc limit 1), 'Asha Asker wants to start Tr Hawks', 'ask: the admin''s bell');
set role authenticated;
select test.expect_error(format($q$select public.admin_answer_team_request(%L, 'approve')$q$, test.id('tr_1')), 'admins only');
set role anon;
select test.expect_error($q$select public.ask_to_start_team('Tr Anon', 'Delhi', 11, 'friend')$q$, 'permission denied');
reset role;

-- ---- Not yet, then Approve ----
set role authenticated;
select test.login(test.id('tr_admin'));
insert into test.ids select 'tr_same', public.create_team('TR. hawks');
select test.eq((select count(*)::int from public.admin_team_requests('open') where id = test.id('tr_1')), 1, 'admin: in the list');
select test.eq((select jsonb_array_length(same_name) from public.admin_team_requests('open') where id = test.id('tr_1')), 1, 'admin: same name flagged');
select test.eq((select phone_masked like '%0001' and phone_masked not like '%93019%' from public.admin_team_requests('open') where id = test.id('tr_1')), true, 'admin: number masked');
select test.expect_error(format($q$select public.admin_answer_team_request(%L, 'maybe')$q$, test.id('tr_1')), 'Choose Approve');
select test.eq(public.admin_answer_team_request(test.id('tr_1'), 'wait'), true, 'wait: saved');
select test.eq(public.admin_answer_team_request(test.id('tr_1'), 'wait'), false, 'wait: a double tap does nothing');
select test.eq((select count(*)::int from public.admin_team_requests('list') where id = test.id('tr_1')), 1, 'wait: on the list');
select test.login('c9e80000-0000-0000-0000-000000000001');
select test.eq(public.my_team_start() ->> 'state', 'waitlisted', 'wait: he sees it');
select test.eq(public.ask_to_start_team('Tr Again', 'Delhi', 11, 'friend'), 'waitlisted', 'wait: no second request');
select test.expect_error($q$select public.create_team('Tr Hawks')$q$, 'New teams start by request');
select test.login(test.id('tr_admin'));
select test.eq(public.admin_answer_team_request(test.id('tr_1'), 'approve'), true, 'approve: from the list');
select test.eq(public.admin_answer_team_request(test.id('tr_1'), 'decline', 'test'), false, 'approve: already answered');
select test.login('c9e80000-0000-0000-0000-000000000001');
select test.eq(public.team_start_approved(), true, 'approve: the button opens the form');
insert into test.ids select 'tr_team', public.create_team('Tr Hawks New');
select test.eq(public.team_start_approved(), false, 'approve: used up');
select test.eq(public.my_team_start() ->> 'problem' like 'You already run a team%', true, 'approve: runs a team now');
select test.expect_error($q$select public.ask_to_start_team('Tr Two', 'Delhi', 11, 'friend')$q$, 'You already run a team');
-- One approval, one team: closing it doesn't give another.
select public.close_team(test.id('tr_team'));
select test.expect_error($q$select public.create_team('Tr Second')$q$, 'New teams start by request');
select test.eq(public.ask_to_start_team('Tr Second', 'Delhi', 11, 'captain'), 'pending', 'approve: he can ask again');
reset role;

-- ---- The messages: the bell once each, and what our server picks up ----
select test.eq((select string_agg(kind, ',' order by created_at, kind desc) from public.notifications where player_id = test.id('Asha_Asker') and kind like 'team_request_%'),
  'team_request_waitlisted,team_request_approved', 'messages: bells');
select test.eq((select count(*)::int from public.notifications where player_id = test.id('Asha_Asker') and kind = 'account_changed'), 0, 'messages: no second bell');
select test.eq((select string_agg(kind || '/' || detail, ',' order by id) from public.account_notices where player_id = test.id('Asha_Asker')),
  'team_request_waitlisted/Tr Hawks,team_request_approved/Tr Hawks', 'messages: queued');
insert into test.ids select 'tr_x', gen_random_uuid();
set role authenticated;
select test.login('c9e80000-0000-0000-0000-000000000001');
do $$
declare n record;
begin
  for n in select * from public.claim_account_notices() loop
    perform public.log_account_notice(n.id, 'whatsapp', 'skipped', 'test');
  end loop;
end $$;
reset role;
select test.eq((select string_agg(template, ',' order by id) from public.message_log where player_id = test.id('Asha_Asker') and template like 'team_request%'),
  'team_request_waitlisted,team_request_approved', 'messages: logged under their own names');

-- ---- Decline ----
set role authenticated;
select test.login('c9e80000-0000-0000-0000-000000000002');
select public.ask_to_start_team('Tr Bala One', 'Pune', 12, 'search');
reset role;
insert into test.ids select 'tr_b1', id from public.team_start_requests where team_name = 'Tr Bala One';
set role authenticated;
select test.login(test.id('tr_admin'));
select test.expect_error(format($q$select public.admin_answer_team_request(%L, 'decline')$q$, test.id('tr_b1')), 'Choose a reason');
select test.expect_error(format($q$select public.admin_answer_team_request(%L, 'decline', 'other', ' ')$q$, test.id('tr_b1')), 'Write the reason');
select test.expect_error(format($q$select public.admin_answer_team_request(%L, 'decline', 'other', 'See www.x.com')$q$, test.id('tr_b1')), 'Web links');
select test.eq(public.admin_answer_team_request(test.id('tr_b1'), 'decline', 'exists', E'Ask Rohit,\nhe runs it.'), true, 'decline: saved');
select test.login('c9e80000-0000-0000-0000-000000000002');
select test.eq(public.my_team_start() ->> 'reason', 'Your team is already on CricSplit. Ask your captain to add you. Ask Rohit, he runs it.', 'decline: one line, with the note');
-- At most 3 in 7 days.
select public.ask_to_start_team('Tr Bala Two', 'Pune', 12, 'search');
select test.login(test.id('tr_admin'));
select public.admin_answer_team_request((select id from public.admin_team_requests('open') where team_name = 'Tr Bala Two'), 'decline', 'other', 'Made up name');
select test.login('c9e80000-0000-0000-0000-000000000002');
select public.ask_to_start_team('Tr Bala Three', 'Pune', 12, 'search');
select test.login(test.id('tr_admin'));
select public.admin_answer_team_request((select id from public.admin_team_requests('open') where team_name = 'Tr Bala Three'), 'decline', 'test');
select test.login('c9e80000-0000-0000-0000-000000000002');
select test.expect_error($q$select public.ask_to_start_team('Tr Bala Four', 'Pune', 12, 'search')$q$, '3 requests in 7 days');
reset role;

-- A week after the first, he can ask again.
update public.team_start_requests set asked_at = now() - interval '7 days 1 minute' where team_name = 'Tr Bala One';
set role authenticated;
select test.login('c9e80000-0000-0000-0000-000000000002');
select test.eq(public.my_team_start() ->> 'problem', null, 'limit: free again after 7 days');
reset role;

-- ---- The limit set in Admin: the form, every team without its own, and nobody removed ----
insert into test.ids select 'tr_lim', id from public.teams where id = test.id('tr_same');
set role authenticated;
select test.login(test.id('tr_admin'));
select test.expect_error($q$select public.admin_set_default_team_max(1)$q$, 'from 2 to 500');
select test.expect_error($q$select public.admin_set_default_team_max(null)$q$, 'from 2 to 500');
select public.admin_set_default_team_max(40);
select test.eq(public.default_team_max(), 40, 'limit: changed');
select test.eq((public.add_player_allowance(test.id('tr_lim')) ->> 'team_max')::int, 40, 'limit: a team without its own follows');
select public.admin_set_team_max_players(test.id('tr_lim'), 35);
select public.admin_set_default_team_max(20);
select test.eq((public.add_player_allowance(test.id('tr_lim')) ->> 'team_max')::int, 35, 'limit: a team''s own limit stays');
select public.admin_set_team_max_players(test.id('tr_lim'), null);
select test.login('c9e80000-0000-0000-0000-000000000002');
select test.expect_error($q$select public.ask_to_start_team('Tr Bala Big', 'Pune', 21, 'search')$q$, 'up to 20 players');
select test.login(test.id('tr_admin'));
select public.admin_set_default_team_max(30);
reset role;
select test.eq((select count(*)::int from public.audit_log where action = 'admin_set_default_team_max'), 3, 'limit: logged');

-- ---- Holds, the per-player block and the one-team rule still win ----
set role authenticated;
select test.login('c9e80000-0000-0000-0000-000000000003');
select public.ask_to_start_team('Tr Chetan', 'Agra', 14, 'social');
reset role;
insert into test.ids select 'tr_c', id from public.team_start_requests where team_name = 'Tr Chetan';
update public.profiles set can_create_teams = false where id = test.id('Chetan_Asker');
set role authenticated;
select test.login(test.id('tr_admin'));
select test.expect_error(format($q$select public.admin_answer_team_request(%L, 'approve')$q$, test.id('tr_c')), 'stopped this player');
reset role;
update public.profiles set can_create_teams = true, suspended_until = now() + interval '1 day' where id = test.id('Chetan_Asker');
set role authenticated;
select test.expect_error(format($q$select public.admin_answer_team_request(%L, 'approve')$q$, test.id('tr_c')), 'on hold');
reset role;
update public.profiles set suspended_until = null where id = test.id('Chetan_Asker');
set role authenticated;
select public.admin_answer_team_request(test.id('tr_c'), 'approve');
reset role;
-- Approved, then held: the approval doesn't get him past the hold.
update public.profiles set suspended_until = now() + interval '1 day' where id = test.id('Chetan_Asker');
set role authenticated;
select test.login('c9e80000-0000-0000-0000-000000000003');
select test.expect_error($q$select public.create_team('Tr Chetan')$q$, 'on hold');
reset role;
update public.profiles set suspended_until = null where id = test.id('Chetan_Asker');
-- Approved, then handed another team: the one-team rule wins, and the approval isn't used up.
update public.teams set captain_id = test.id('Chetan_Asker') where id = test.id('tr_same');
set role authenticated;
select test.expect_error($q$select public.create_team('Tr Chetan')$q$, 'You already run another team');
select test.eq(public.team_start_approved(), true, 'one team: approval kept');
reset role;

-- ---- Teams open to everyone: no need to ask, and an old request closes itself ----
update public.app_settings set on_value = true where key = 'teams_open';
set role authenticated;
select test.login('c9e80000-0000-0000-0000-000000000001');
select public.create_team('Tr Open XI');
reset role;
select test.eq((select status || (used_at is not null)::text from public.team_start_requests where team_name = 'Tr Second'), 'approvedtrue', 'open: request settled');
set role authenticated;
select test.login('c9e80000-0000-0000-0000-000000000002');
select test.expect_error($q$select public.ask_to_start_team('Tr Bala Five', 'Pune', 12, 'search')$q$, 'don''t need to ask');
reset role;

-- ---- Tidying ----
update public.team_start_requests set decided_at = now() - interval '91 days' where team_name = 'Tr Bala One';
select public.cron_forget_team_start_requests();
select test.eq((select count(*)::int from public.team_start_requests where player_id = test.id('Bala_Asker')), 2, 'tidy: old answers go');
select test.eq((select count(*)::int from public.team_start_requests where id = test.id('tr_c')), 1, 'tidy: an unused approval stays');
update public.profiles set deleted_at = now() where id = test.id('Bala_Asker');
select test.eq((select count(*)::int from public.team_start_requests where player_id = test.id('Bala_Asker')), 0, 'tidy: a deleted account''s requests go');
