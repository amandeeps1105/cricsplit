-- Who's playing (19 Dec 2026, W28). Runs after join_link_test.sql.
\set QUIET on
set client_min_messages = warning;

reset role;
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data)
select ('cadd0000-0000-0000-0000-00000000000' || i)::uuid, '91930099120' || i, now(), now(), jsonb_build_object('full_name', n)
  from unnest(array['Avail Captain', 'Avail Treasurer', 'Avail Player', 'Avail Other', 'Avail Stranger']) with ordinality x(n, i);
insert into test.ids select 'av_' || right(auth_user_id::text, 1), id from public.profiles where auth_user_id::text like 'cadd0000%';
update public.profiles set history_consent_at = now() where auth_user_id::text like 'cadd0000%';
create function test.av(i int) returns void language sql as $$ select test.login(('cadd0000-0000-0000-0000-00000000000' || i)::uuid) $$;
grant execute on function test.av(int) to authenticated;
-- A day from now, in India.
create function test.day(i int) returns date language sql stable as $$ select (now() at time zone 'Asia/Kolkata')::date + i $$;
grant execute on function test.day(int) to authenticated;
create function test.ask(p_opp text, p_day int, p_reply interval default '1 hour') returns uuid language sql as $$
  select public.ask_availability(test.id('av_team'), p_opp, 'Sector 21 ground', test.day(p_day), '07:30', 11, now() + p_reply) $$;
grant execute on function test.ask(text, int, interval) to authenticated;
grant insert on test.ids to authenticated;

set role authenticated;
select test.av(1);
insert into test.ids select 'av_team', public.create_team('Avail XI');
select public.add_player(test.id('av_team'), 'Avail Treasurer', '9300991202');
select public.add_player(test.id('av_team'), 'Avail Player', '9300991203');
select public.add_player(test.id('av_team'), 'Avail Other', '9300991204');
insert into test.ids select 'av_offline', public.add_player(test.id('av_team'), 'Avail Offline', '9300991209');
reset role;
update public.teams set treasurer_id = test.id('av_2') where id = test.id('av_team');

-- Off: refused, whoever asks. (The tests switch everything on at the start; a new install starts with it off.)
update public.app_settings set on_value = false where key = 'availability_open';
set role authenticated;
select test.expect_error($q$select test.ask('Off XI', 5)$q$, 'switched off');
reset role;
delete from public.app_settings where key = 'availability_open';
set role authenticated;
select test.expect_error($q$select test.ask('Off XI', 5)$q$, 'switched off');
reset role;
insert into public.app_settings (key, on_value) values ('availability_open', true);

-- Asking: the captain only, with sensible details.
set role authenticated;
select test.av(2);
select test.expect_error($q$select test.ask('Rivals', 5)$q$, 'only the captain');
select test.av(3);
select test.expect_error($q$select test.ask('Rivals', 5)$q$, 'only the captain');
select test.av(5);
select test.expect_error($q$select test.ask('Rivals', 5)$q$, 'only the captain');
select test.av(1);
select test.expect_error($q$select test.ask('Rivals', -1)$q$, 'hasn''t started');
select test.expect_error($q$select test.ask('Rivals', 200)$q$, 'next 6 months');
select test.expect_error($q$select test.ask('Rivals', 5, '-1 hour')$q$, 'hasn''t passed');
select test.expect_error($q$select test.ask('Rivals', 5, '7 days')$q$, 'before the match starts');
select test.expect_error($q$select test.ask('Rivals <b>', 5)$q$, 'can only use English');
select test.expect_error(format('select public.ask_availability(%L, ''Rivals'', ''Ground'', test.day(5), ''07:30'', 1, now() + interval ''1 hour'')', test.id('av_team')), 'between 2 and 30');
insert into test.ids select 'av_q', test.ask('Rivals', 5);
select test.expect_error($q$select test.ask('rivals', 5)$q$, 'already asked');
select test.ask('Second', 6);
insert into test.ids select 'av_q3', test.ask('Third', 7);
select test.expect_error($q$select test.ask('Fourth', 8)$q$, '3 matches at a time');
select test.expect_error('select * from public.availability_questions', 'permission denied');
select test.expect_error('select * from public.availability_answers', 'permission denied');
reset role;
select test.eq((select count(*) from public.notifications where link = '/playing/' || test.id('av_q')), 3::bigint, 'a bell for each registered player, not the captain');
select test.eq((select title from public.notifications where link = '/playing/' || test.id('av_q') limit 1), 'Are you playing? Avail XI vs Rivals', 'the bell');
select test.eq((select body like '%, 7:30 am at Sector 21 ground. Reply by %' from public.notifications where link = '/playing/' || test.id('av_q') limit 1), true, 'the bell''s details');
select test.eq(public.availability_when('2026-12-26', '19:05'), 'Sat 26 Dec, 7:05 pm', 'date and time');

-- Nobody outside the team sees anything, not even that it exists.
set role authenticated;
select test.av(5);
select test.eq(public.availability_question(test.id('av_q'))::text, '{"found": false}', 'a stranger sees nothing');
select test.eq(public.availability_question(gen_random_uuid())::text, '{"found": false}', 'the same as a wrong link');
select test.eq((select count(*) from public.my_availability(test.id('av_team'))), 0::bigint, 'nor in the list');
select test.expect_error(format('select public.answer_availability(%L, ''in'')', test.id('av_q')), 'only players in this team');
select test.expect_error(format('select public.cancel_availability(%L)', test.id('av_q')), 'only the captain');
reset role;
select set_config('request.jwt.claim.sub', '', false);
set role anon;
select test.expect_error('select public.availability_question(gen_random_uuid())', 'permission denied');
select test.expect_error('select * from public.my_availability()', 'permission denied');
reset role;

-- Answering for himself; changing it; not for others.
set role authenticated;
select test.av(3);
select test.eq((select my_answer from public.my_availability() where id = test.id('av_q')), null::text, 'not answered yet');
select public.answer_availability(test.id('av_q'), 'in');
select public.answer_availability(test.id('av_q'), 'maybe');
select test.eq((select my_answer || in_count || out_count || maybe_count || waiting_count from public.my_availability() where id = test.id('av_q')), 'maybe0014', 'Maybe does not count as In');
select test.expect_error(format('select public.answer_availability(%L, ''yes'')', test.id('av_q')), 'In, Out or Maybe');
select test.expect_error(format('select public.answer_availability(%L, ''in'', %L)', test.id('av_q'), test.id('av_4')), 'only the captain can answer');
select test.av(2);
select test.expect_error(format('select public.answer_availability(%L, ''in'', %L)', test.id('av_q'), test.id('av_4')), 'only the captain can answer');
select test.expect_error(format('select public.change_availability(%L, ''X Team'', ''Ground'', test.day(5), ''08:00'', 11, now() + interval ''1 hour'')', test.id('av_q')), 'only the captain');
-- The captain answers for players, one of them not on CricSplit yet; it says so. A player's own answer takes over.
select test.av(1);
select public.answer_availability(test.id('av_q'), 'in', test.id('av_offline'));
select public.answer_availability(test.id('av_q'), 'in', test.id('av_3'));
select public.answer_availability(test.id('av_q'), 'in');
select test.expect_error(format('select public.answer_availability(%L, ''in'', %L)', test.id('av_q'), test.id('av_5')), 'isn''t in this team');
select test.av(4);
select public.answer_availability(test.id('av_q'), 'out');
select test.eq((select string_agg((x ->> 'full_name') || ':' || coalesce(x ->> 'answer', '-') || ':' || (x ->> 'by_captain'), ', ' order by i)
  from jsonb_array_elements(public.availability_question(test.id('av_q')) -> 'players') with ordinality y(x, i)),
  'Avail Captain:in:false, Avail Offline:in:true, Avail Other:out:false, Avail Player:in:true, Avail Treasurer:-:false', 'everyone''s answers');
select test.eq((select string_agg(distinct k, ',' order by k) from jsonb_array_elements(public.availability_question(test.id('av_q')) -> 'players') x, jsonb_object_keys(x) k),
  'answer,avatar_url,by_captain,full_name,player_id', 'no numbers, UPI IDs or dues');
select test.av(3);
select public.answer_availability(test.id('av_q'), 'in');
reset role;
select test.eq((select by_captain from public.availability_answers where question_id = test.id('av_q') and player_id = test.id('av_3')), false, 'now his own answer');

-- Answers touch no match and no money.
select test.eq((select count(*) from public.matches where team_id = test.id('av_team')), 0::bigint, 'no match');
select test.eq((select count(*) from public.match_participants where player_id in (test.id('av_3'), test.id('av_4'))), 0::bigint, 'in no player list');

-- After the reply-by time: only the captain.
update public.availability_questions set reply_by = now() - interval '1 minute' where id = test.id('av_q');
set role authenticated;
select test.expect_error(format('select public.answer_availability(%L, ''out'')', test.id('av_q')), 'Replies closed on');
select test.av(2);
select test.expect_error(format('select public.answer_availability(%L, ''out'')', test.id('av_q')), 'Replies closed on');
select test.av(1);
select public.answer_availability(test.id('av_q'), 'out', test.id('av_2'));
-- Changing other details keeps the passed time; a later time opens replies again.
select public.change_availability(test.id('av_q'), 'New Rivals', 'Sector 9', test.day(5), '08:00', 12, (public.availability_question(test.id('av_q')) ->> 'reply_by')::timestamptz);
select test.eq((select opponent || needed from public.my_availability(test.id('av_team')) where id = test.id('av_q')), 'New Rivals12', 'changed');
select test.eq(public.availability_question(test.id('av_q')) ->> 'replies_open', 'false', 'still closed');
select test.expect_error(format('select public.change_availability(%L, ''New Rivals'', ''Sector 9'', test.day(5), ''08:00'', 12, now() - interval ''2 hours'')', test.id('av_q')), 'hasn''t passed');
select public.change_availability(test.id('av_q'), 'New Rivals', 'Sector 9', test.day(5), '08:00', 12, now() + interval '1 hour');
select test.eq(public.availability_question(test.id('av_q')) ->> 'replies_open', 'true', 'open again');

-- A player who left doesn't count; a held player can't answer, a held captain can't ask.
select public.remove_player(test.id('av_team'), test.id('av_4'));
select test.eq((select in_count || ',' || out_count || ',' || waiting_count from public.my_availability(test.id('av_team')) where id = test.id('av_q')), '3,1,0', 'only current players count');
select test.av(4);
select test.eq(public.availability_question(test.id('av_q'))::text, '{"found": false}', 'a former player sees nothing');
reset role;
update public.profiles set suspended_until = now() + interval '3 days' where id in (test.id('av_1'), test.id('av_3'));
set role authenticated;
select test.av(3);
select test.expect_error(format('select public.answer_availability(%L, ''out'')', test.id('av_q')), 'on hold until');
select test.av(1);
select test.expect_error(format('select public.cancel_availability(%L)', test.id('av_q')), 'on hold until');
reset role;
update public.profiles set suspended_until = null where id in (test.id('av_1'), test.id('av_3'));

-- Switched off: nothing shown or accepted, nothing lost.
update public.app_settings set on_value = false where key = 'availability_open';
set role authenticated;
select test.eq(public.availability_question(test.id('av_q'))::text, '{"found": false}', 'off: hidden');
select test.eq((select count(*) from public.my_availability(test.id('av_team'))), 0::bigint, 'off: not listed');
select test.expect_error(format('select public.answer_availability(%L, ''out'')', test.id('av_q')), 'switched off');
select test.expect_error(format('select public.cancel_availability(%L)', test.id('av_q')), 'switched off');
select test.expect_error(format('select public.change_availability(%L, ''X Team'', ''Ground'', test.day(5), ''08:00'', 11, now() + interval ''1 hour'')', test.id('av_q')), 'switched off');
reset role;
update public.app_settings set on_value = true where key = 'availability_open';
set role authenticated;
select test.eq((select in_count from public.my_availability(test.id('av_team')) where id = test.id('av_q')), 3, 'on again: all back');

-- Cancelling: one bell each, once; frees a place; no more answers.
select public.cancel_availability(test.id('av_q3'));
select public.cancel_availability(test.id('av_q3'));
select test.eq(public.availability_question(test.id('av_q3')) ->> 'state', 'cancelled', 'the link says cancelled');
select test.expect_error(format('select public.answer_availability(%L, ''in'')', test.id('av_q3')), 'called this match off');
select test.ask('Fourth', 8);
reset role;
select test.eq((select count(*) from public.notifications where kind = 'availability_cancelled' and player_id = test.id('av_3')), 1::bigint, 'told once');

-- The match: captain or treasurer, with the players he ticks; the usual draft; once.
set role authenticated;
select test.av(3);
select test.expect_error(format('select public.create_match_from_question(%L, test.day(5), ''New Rivals'', ''Sector 9'', array[%L]::uuid[])', test.id('av_q'), test.id('av_3')), 'only the captain or treasurer');
select test.av(1);
select test.expect_error(format('select public.create_match_from_question(%L, test.day(8), ''Third'', ''Sector 9'', array[%L]::uuid[])', test.id('av_q3'), test.id('av_3')), 'was called off');
select test.av(2);
insert into test.ids select 'av_m', public.create_match_from_question(test.id('av_q'), test.day(5), 'New Rivals', 'Sector 9', array[test.id('av_1'), test.id('av_3')]);
select test.expect_error(format('select public.create_match_from_question(%L, test.day(5), ''New Rivals'', ''Sector 9'', array[%L]::uuid[])', test.id('av_q'), test.id('av_3')), 'already made');
select test.eq((select status::text from public.matches where id = test.id('av_m')), 'draft', 'a draft');
select test.eq((select count(*) from public.match_participants where match_id = test.id('av_m')), 2::bigint, 'only those ticked, not everyone who said In');
select test.eq((select count(*) from public.my_availability(test.id('av_team')) where id = test.id('av_q')), 0::bigint, 'the question is closed');
select test.eq(public.availability_question(test.id('av_q')) ->> 'match_id', test.id('av_m')::text, 'the treasurer gets the match');
select test.av(3);
select test.eq(public.availability_question(test.id('av_q')) ->> 'match_id', null::text, 'a player doesn''t');
select test.expect_error(format('select public.answer_availability(%L, ''out'')', test.id('av_q')), 'already made');
select test.av(1);
select public.delete_match(test.id('av_m'));
select test.eq(public.availability_question(test.id('av_q')) ->> 'state', 'open', 'a deleted draft opens it again');

-- After the match date: gone for players, still there for the captain and treasurer to make the match.
reset role;
update public.availability_questions set match_date = test.day(-1) where id = test.id('av_q');
set role authenticated;
select test.eq((select count(*) from public.my_availability(test.id('av_team')) where id = test.id('av_q')), 1::bigint, 'captain still sees it');
select test.eq((select count(*) from public.my_availability() where id = test.id('av_q')), 0::bigint, 'not on Home');
select test.av(3);
select test.eq((select count(*) from public.my_availability(test.id('av_team')) where id = test.id('av_q')), 0::bigint, 'players don''t');

-- Limits and clean-up.
reset role;
update public.rate_limits set max_count = 1 where action = 'answer_availability';
set role authenticated;
select test.expect_error(format('select public.answer_availability(%L, ''out'')', (select id from public.my_availability() limit 1)), 'too often');
reset role;
update public.rate_limits set max_count = 100000 where action = 'answer_availability';
update public.availability_questions set match_date = test.day(-30) where id = test.id('av_q');
select public.cron_forget_availability();
select test.eq((select count(*) from public.availability_questions where id = test.id('av_q')), 1::bigint, 'kept on day 30');
update public.availability_questions set match_date = test.day(-31) where id = test.id('av_q');
select public.cron_forget_availability();
select test.eq((select count(*) from public.availability_questions where id = test.id('av_q')), 0::bigint, 'deleted after 30 days');
select test.eq((select count(*) from public.availability_answers where question_id = test.id('av_q')), 0::bigint, 'with its answers');
insert into public.availability_answers (question_id, player_id, answer)
  select id, test.id('av_offline'), 'in' from public.availability_questions where team_id = test.id('av_team') limit 1;
update public.profiles set deleted_at = now() where id = test.id('av_offline');
select test.eq((select count(*) from public.availability_answers where player_id = test.id('av_offline')), 0::bigint, 'deleted account: answers gone');
select test.eq(has_function_privilege('authenticated', 'public.cron_forget_availability()', 'execute'), false, 'players cannot run the clean-up');
\echo 'availability tests passed'
