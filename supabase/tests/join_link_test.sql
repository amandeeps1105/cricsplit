-- Team join link (19 Dec 2026, W27). Runs after repeat_match_test.sql.
\set QUIET on
set client_min_messages = warning;

reset role;
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data)
select ('cabb0000-0000-0000-0000-00000000000' || i)::uuid, '91930099110' || i, now(), now(), jsonb_build_object('full_name', n)
  from unnest(array['Join Captain', 'Join Asker', 'Join Other', 'Join Treasurer', 'Join Held', 'Join Newbie']) with ordinality x(n, i);
insert into test.ids select 'jn_' || right(auth_user_id::text, 1), id from public.profiles where auth_user_id::text like 'cabb0000%';
update public.profiles set history_consent_at = now() where auth_user_id::text like 'cabb0000%' and full_name <> 'Join Newbie';
create table test.join_link (n int, token text);
grant all on test.join_link to authenticated, anon;
create function test.jl(i int) returns text language sql stable as $$ select token from test.join_link where n = i $$;
grant execute on function test.jl(int) to authenticated, anon;

set role authenticated;
select test.login('cabb0000-0000-0000-0000-000000000001');
insert into test.ids select 'jn_team', public.create_team('Join XI');
insert into test.ids select 'jn_team2', public.create_team('Join Second');
select public.add_player(test.id('jn_team'), 'Join Treasurer', '9300991104');
reset role;
update public.teams set treasurer_id = test.id('jn_4') where id = test.id('jn_team');
set role authenticated;

-- The link: captain only; a second tap keeps the same one.
select test.eq((select count(*) from public.team_join_link(test.id('jn_team'))), 0::bigint, 'no link at first');
insert into test.join_link select 1, token from public.share_join_link(test.id('jn_team'));
select test.eq((select token from public.share_join_link(test.id('jn_team'))), test.jl(1), 'sharing again keeps the live link');
select test.eq((select expires_at between now() + interval '6 days 23 hours' and now() + interval '7 days 1 minute' from public.team_join_link(test.id('jn_team'))), true, '7 days');
select test.login('cabb0000-0000-0000-0000-000000000004');
select test.expect_error(format('select public.share_join_link(%L)', test.id('jn_team')), 'only the captain');
select test.expect_error(format('select public.team_join_link(%L)', test.id('jn_team')), 'only the captain');
select test.expect_error(format('select public.stop_join_link(%L)', test.id('jn_team')), 'only the captain');
select test.expect_error(format('select public.team_join_requests_list(%L)', test.id('jn_team')), 'only the captain');
select test.eq(public.join_link_info(test.jl(1)) ->> 'state', 'member', 'already in the team');
select test.expect_error('select * from public.team_join_links', 'permission denied');
select test.expect_error('select * from public.team_join_requests', 'permission denied');

-- Logged out: name and logo only, and nothing for a wrong link.
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select test.eq((select string_agg(k, ',' order by k) from jsonb_object_keys(public.join_link_info(test.jl(1))) k), 'found,logo_url,state,team_name', 'logged out: name and logo only');
select test.eq(public.join_link_info('nosuchlinknosuchlink1234')::text, '{"found": false}', 'a wrong link shows nothing');
select test.expect_error(format('select public.ask_to_join(%L)', test.jl(1)), 'permission denied');
reset role;

-- Asking: not a member until approved; asking twice is one request and one bell.
set role authenticated;
select test.login('cabb0000-0000-0000-0000-000000000002');
select test.eq(public.ask_to_join(test.jl(1)), 'pending', 'asked');
select test.eq(public.ask_to_join(test.jl(1)), 'pending', 'asked again: same request');
select test.eq(public.join_link_info(test.jl(1)) ? 'team_id', false, 'the team id only for members');
select test.eq((select count(*) from public.teams where id = test.id('jn_team')), 0::bigint, 'asking shows him nothing of the team');
select test.eq((select string_agg(team_name, ',') from public.my_join_requests()), 'Join XI', 'he sees it is waiting');
select test.login('cabb0000-0000-0000-0000-000000000006');
select test.expect_error(format('select public.ask_to_join(%L)', test.jl(1)), 'Finish setting up');
reset role;
select test.eq((select count(*) from public.notifications where player_id = test.id('jn_1') and kind = 'join_request'), 1::bigint, 'one bell for the captain');
select test.eq((select title || ' ' || link from public.notifications where player_id = test.id('jn_1') and kind = 'join_request'),
  'Join Asker wants to join Join XI /teams/' || test.id('jn_team') || '/players', 'the bell');
insert into test.ids select 'jn_r1', id from public.team_join_requests where player_id = test.id('jn_2');

-- Only the captain answers; he sees a masked number.
set role authenticated;
select test.expect_error(format('select public.answer_join_request(%L, true)', test.id('jn_r1')), 'only the captain');
select test.login('cabb0000-0000-0000-0000-000000000004');
select test.expect_error(format('select public.answer_join_request(%L, true)', test.id('jn_r1')), 'only the captain');
select test.login('cabb0000-0000-0000-0000-000000000001');
select test.eq((select full_name || (phone_masked like '%9300991102%')::text || played_before::text from public.team_join_requests_list(test.id('jn_team'))), 'Join Askerfalsefalse', 'masked number');
-- A full team refuses, and the request stays.
reset role;
update public.teams set max_players = 2 where id = test.id('jn_team');
set role authenticated;
select test.expect_error(format('select public.answer_join_request(%L, true)', test.id('jn_r1')), 'already has 2 players');
reset role;
update public.teams set max_players = null where id = test.id('jn_team');
set role authenticated;
select test.eq(public.answer_join_request(test.id('jn_r1'), true), true, 'approved');
select test.eq(public.answer_join_request(test.id('jn_r1'), false), false, 'a second answer does nothing');
reset role;
select test.eq((select status::text from public.team_members where team_id = test.id('jn_team') and player_id = test.id('jn_2')), 'active', 'in the team');
select test.eq((select title || ': ' || body from public.notifications where player_id = test.id('jn_2') and kind = 'team_added'), 'You''re in Join XI: Join approved your request to join.', 'he is told');
select test.eq((select count(*) from public.rate_events where actor = test.id('jn_1') and action = 'add_player'), 1::bigint, 'approving does not use up the add limit');

-- Declined: told without a reason, and a 7-day wait.
set role authenticated;
select test.login('cabb0000-0000-0000-0000-000000000003');
select public.ask_to_join(test.jl(1));
select test.login('cabb0000-0000-0000-0000-000000000001');
select public.answer_join_request((select id from public.team_join_requests_list(test.id('jn_team'))), false);
select test.login('cabb0000-0000-0000-0000-000000000003');
select test.eq(public.join_link_info(test.jl(1)) ->> 'state', 'declined', 'declined');
select test.expect_error(format('select public.ask_to_join(%L)', test.jl(1)), 'didn''t accept your last request');
reset role;
select test.eq((select title || body || coalesce(link, '-') from public.notifications where player_id = test.id('jn_3') and kind = 'join_declined'), 'Your request to join Join XI wasn''t accepted-', 'no reason');
update public.team_join_requests set decided_at = now() - interval '8 days' where player_id = test.id('jn_3');
set role authenticated;
select test.eq(public.ask_to_join(test.jl(1)), 'pending', 'may ask again after 7 days');
-- The captain adds his number instead: nothing left to answer.
select test.login('cabb0000-0000-0000-0000-000000000001');
select public.add_player(test.id('jn_team'), 'Join Other', '9300991103');
select test.eq((select count(*) from public.team_join_requests_list(test.id('jn_team'))), 0::bigint, 'added by number settles the request');
reset role;
select test.eq((select body from public.notifications where player_id = test.id('jn_3') and kind = 'team_added'), 'Join added you to the team.', 'the usual bell');

-- Holds and bans, when asking and when approving.
set role authenticated;
select test.login('cabb0000-0000-0000-0000-000000000005');
select public.ask_to_join(test.jl(1));
reset role;
insert into test.ids select 'jn_r5', id from public.team_join_requests where player_id = test.id('jn_5');
update public.profiles set suspended_until = now() + interval '3 days' where id = test.id('jn_5');
set role authenticated;
select test.expect_error(format('select public.ask_to_join(%L)', test.jl(1)), 'on hold until');
select test.login('cabb0000-0000-0000-0000-000000000001');
select test.expect_error(format('select public.answer_join_request(%L, true)', test.id('jn_r5')), 'can''t join a team right now');
reset role;
update public.profiles set suspended_until = null, on_hold_until = now() + interval '3 days' where id = test.id('jn_5');
set role authenticated;
select test.expect_error(format('select public.answer_join_request(%L, true)', test.id('jn_r5')), 'can''t join a team right now');
reset role;
update public.profiles set on_hold_until = null, banned_at = now() where id = test.id('jn_5');
set role authenticated;
select test.eq((select count(*) from public.team_join_requests_list(test.id('jn_team'))), 0::bigint, 'a banned player is not listed');
select test.expect_error(format('select public.answer_join_request(%L, true)', test.id('jn_r5')), 'can''t join a team right now');
reset role;
update public.profiles set banned_at = null where id = test.id('jn_5');
-- A captain on hold can't let people in.
update public.profiles set suspended_until = now() + interval '3 days' where id = test.id('jn_1');
set role authenticated;
select test.expect_error(format('select public.answer_join_request(%L, true)', test.id('jn_r5')), 'on hold until');
reset role;
update public.profiles set suspended_until = null where id = test.id('jn_1');

-- Switched off, expired, closed: dead for everyone; a new link is a different one.
set role authenticated;
select public.stop_join_link(test.id('jn_team'));
select test.eq(public.join_link_info(test.jl(1))::text, '{"found": false}', 'switched off');
insert into test.join_link select 2, token from public.share_join_link(test.id('jn_team'));
select test.eq(test.jl(2) <> test.jl(1), true, 'a new link');
select test.login('cabb0000-0000-0000-0000-000000000006');
select test.expect_error(format('select public.ask_to_join(%L)', test.jl(1)), 'expired or was switched off');
reset role;
update public.team_join_links set expires_at = now() - interval '1 minute' where team_id = test.id('jn_team');
set role authenticated;
select test.eq(public.join_link_info(test.jl(2))::text, '{"found": false}', 'expired');
select test.login('cabb0000-0000-0000-0000-000000000001');
insert into test.join_link select 3, token from public.share_join_link(test.id('jn_team2'));
select public.close_team(test.id('jn_team2'));
select test.eq(public.join_link_info(test.jl(3))::text, '{"found": false}', 'a closed team''s link is dead');
select test.expect_error(format('select public.share_join_link(%L)', test.id('jn_team2')), 'team is closed');

-- 5 requests a day (one was sent above).
reset role;
update public.rate_limits set max_count = 5 where action = 'join_request';
insert into public.rate_events (actor, action) select test.id('jn_5'), 'join_request' from generate_series(1, 4);
delete from public.team_join_requests where player_id = test.id('jn_5');
set role authenticated;
insert into test.join_link select 4, token from public.share_join_link(test.id('jn_team'));
select test.login('cabb0000-0000-0000-0000-000000000005');
select test.expect_error(format('select public.ask_to_join(%L)', test.jl(4)), 'too often');
reset role;

-- Clean-up: a deleted account's requests, and old ones.
insert into public.team_join_requests (team_id, player_id) values (test.id('jn_team'), test.id('jn_6'));
update public.profiles set deleted_at = now() where id = test.id('jn_6');
select test.eq((select count(*) from public.team_join_requests where player_id = test.id('jn_6')), 0::bigint, 'deleted account: request gone');
insert into public.team_join_requests (team_id, player_id, asked_at) values (test.id('jn_team'), test.id('jn_5'), now() - interval '31 days');
select public.cron_forget_join_requests();
select test.eq((select count(*) from public.team_join_requests where player_id = test.id('jn_5')), 0::bigint, 'nobody answered in 30 days');
select test.eq(has_function_privilege('authenticated', 'public.cron_forget_join_requests()', 'execute'), false, 'players cannot run the clean-up');
update public.rate_limits set max_count = 100000 where action = 'join_request';
\echo 'join link tests passed'
