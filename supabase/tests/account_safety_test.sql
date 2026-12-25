-- Security round, group 2 (account safety): phone checks, add limits, "not on
-- WhatsApp", logins (one app + one browser, alerts, log out everywhere), email
-- codes for numbers unused for 6 months and for the admin.
-- Runs after permissions_test.sql (uses its test helpers and people).
\set QUIET on
set client_min_messages = warning;
select decrypted_secret as server_key from vault.decrypted_secrets where name = 'cricsplit_cron_key' \gset

grant usage on schema test to anon;
grant execute on function test.expect_error(text, text) to anon;

-- Act as a login: who, and which session (or none).
create function test.as_session(p_auth uuid, p_session uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_auth::text, false),
         set_config('request.jwt.claim.session_id', coalesce(p_session::text, ''), false)
$$;
grant execute on function test.as_session(uuid, uuid) to authenticated;
-- A player's id by number (the table's phone column isn't readable by players).
create function test.pid(p_phone text) returns uuid language sql stable security definer as $$
  select id from public.profiles where phone = p_phone
$$;
grant execute on function test.pid(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Indian mobiles only, no junk
-- ---------------------------------------------------------------------------
select test.eq(public.normalize_phone('98712 34560'), '919871234560', 'ordinary number');
select test.eq(public.normalize_phone('+91 6012 345 678'), '916012345678', 'starts with 6');
select test.expect_error($q$select public.normalize_phone('5123456789')$q$, 'starting with 6, 7, 8 or 9');
select test.expect_error($q$select public.normalize_phone('+44 7700 900123')$q$, 'valid mobile');
select test.expect_error($q$select public.normalize_phone('12345')$q$, 'valid mobile');
select test.expect_error($q$select public.normalize_phone('9999999999')$q$, 'real mobile');
select test.expect_error($q$select public.normalize_phone('9000000000')$q$, 'real mobile');
select test.expect_error($q$select public.normalize_phone('9876543210')$q$, 'real mobile');
select test.expect_error($q$select public.normalize_phone('6789012345')$q$, 'real mobile');
-- New sign-ups too (one message for every refused number).
select test.expect_error($q$insert into auth.users (phone) values ('447700900123')$q$, 'can''t be used');
select test.expect_error($q$insert into auth.users (phone) values ('919999999999')$q$, 'can''t be used');

-- ---------------------------------------------------------------------------
-- 2 + 3. Adding players: limits, team size, "not on WhatsApp", pause
-- ---------------------------------------------------------------------------
insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data) values
  ('c2000000-0000-0000-0000-000000000001', '919600100001', now(), '{"full_name":"Cap Limit"}'),
  ('c2000000-0000-0000-0000-000000000002', '919600100002', now(), '{"full_name":"Plain Player"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles
 where auth_user_id in ('c2000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000002');
update public.rate_limits set max_count = 3 where action = 'add_player';
update public.rate_limits set max_count = 4 where action = 'add_player_day';
set role authenticated;
select test.login('c2000000-0000-0000-0000-000000000001');
insert into test.ids select 'team_lim', public.create_team('Limit XI');
select public.add_player(test.id('team_lim'), 'One Player', '9600200001');
select public.add_player(test.id('team_lim'), 'Two Player', '9600200002');
select public.add_player(test.id('team_lim'), 'Plain Player', '9600100002');
select test.expect_error(format($q$select public.add_player(%L, 'Four', '9600200004')$q$, test.id('team_lim')), 'up to 3 players an hour');
-- Already in the team: not counted, not refused.
select test.eq(public.add_player(test.id('team_lim'), 'One Player', '9600200001') is not null, true, 'adding someone already in is fine');
select test.eq((public.add_player_allowance(test.id('team_lim')) ->> 'hour_left')::int, 0, 'allowance: none left this hour');
reset role;
update public.rate_events set at = at - interval '2 hours' where actor = test.id('Cap_Limit');
set role authenticated;
select public.add_player(test.id('team_lim'), 'Four Player', '9600200004');
select test.expect_error(format($q$select public.add_player(%L, 'Five', '9600200005')$q$, test.id('team_lim')), 'up to 4 players a day');
reset role;
update public.rate_limits set max_count = 100000 where action in ('add_player', 'add_player_day');

-- 50 current players per team, the admin can change it (not the captain).
set role authenticated;
select test.expect_error(format($q$select public.admin_set_team_max_players(%L, 6)$q$, test.id('team_lim')), 'admins only');
select test.login(test.id('auth_aman'));
select public.admin_set_team_max_players(test.id('team_lim'), 6);
select test.expect_error(format($q$select public.admin_set_team_max_players(%L, 1)$q$, test.id('team_lim')), '2 to 500');
select test.login('c2000000-0000-0000-0000-000000000001');
select test.eq((public.add_player_allowance(test.id('team_lim')) ->> 'team_max')::int, 6, 'raised limit shown');
select public.add_player(test.id('team_lim'), 'Six Player', '9600200006');
select test.expect_error(format($q$select public.add_player(%L, 'Seven', '9600200007')$q$, test.id('team_lim')), '6 players, the most allowed');
-- Removing someone makes room; re-adding a removed player counts as adding.
select public.remove_player(test.id('team_lim'), test.pid('919600200006'));
select test.eq(public.add_player(test.id('team_lim'), 'Six Player', '9600200006') is not null, true, 'room again after removing');
select test.expect_error(format($q$select public.add_player(%L, 'Seven', '9600200007')$q$, test.id('team_lim')), 'the most allowed');
reset role;
update public.teams set max_players = null where id = test.id('team_lim');

-- WhatsApp says 3 numbers can't get messages: flagged, and adding pauses for 24 hours.
set role authenticated;
select public.log_message('team_invite', test.pid('919600200001'), test.id('team_lim'),
                          'failed', 'WhatsApp rejected the message (131026: Message undeliverable)');
select public.log_message('team_invite', test.pid('919600200002'), test.id('team_lim'),
                          'sent', null, p_meta_id => 'wamid.test-2');
select public.log_message('team_invite', test.pid('919600200004'), test.id('team_lim'),
                          'sent', null, p_meta_id => 'wamid.test-4');
select test.eq((select whatsapp_ok from public.team_roster(test.id('team_lim')) where full_name = 'One Player'), false, 'captain sees not on WhatsApp');
select test.eq((select whatsapp_ok from public.team_roster(test.id('team_lim')) where full_name = 'Two Player'), true, 'others fine');
select test.eq((select count(*) from public.invite_message_data(test.id('team_lim'), test.pid('919600200001'))),
               0::bigint, 'no more invites to a refused number');
-- The webhook (server key only) reports the other two later.
select test.expect_error($q$select public.whatsapp_undeliverable('wrong', 'wamid.test-2', 131026)$q$, 'not allowed');
select public.whatsapp_undeliverable(:'server_key', 'wamid.test-2', 131026);
select test.eq(public.add_player(test.id('team_lim'), 'Eight Player', '9600200008') is not null, true, 'two unreachable: still allowed');
select public.whatsapp_undeliverable(:'server_key', 'wamid.test-4', 131026);
select test.expect_error(format($q$select public.add_player(%L, 'Nine', '9600200009')$q$, test.id('team_lim')), 'paused until');
select test.eq(public.add_player_allowance(test.id('team_lim')) ->> 'paused_until' is not null, true, 'allowance shows the pause');
-- A plain player sees no WhatsApp flag at all.
select test.login('c2000000-0000-0000-0000-000000000002');
select test.eq((select whatsapp_ok from public.team_roster(test.id('team_lim')) where full_name = 'One Player'), null::boolean, 'players don''t see the flag');
reset role;
select test.eq((select status from public.message_log where meta_id = 'wamid.test-2'), 'failed', 'log updated by the webhook');
-- A day later the pause lifts.
update public.message_log set unreachable_at = unreachable_at - interval '25 hours' where sent_by = test.id('Cap_Limit');
set role authenticated;
select test.login('c2000000-0000-0000-0000-000000000001');
select test.eq(public.add_player(test.id('team_lim'), 'Nine Player', '9600200009') is not null, true, 'pause over after 24 hours');
reset role;

-- ---------------------------------------------------------------------------
-- 5. Logins: alerts, one app + one browser, log out everywhere
-- ---------------------------------------------------------------------------
insert into auth.users (id, phone, phone_confirmed_at, email, email_confirmed_at, created_at, raw_user_meta_data) values
  ('c5000000-0000-0000-0000-000000000001', '919600300001', now(), 'lia@example.com', now(), now() - interval '30 days', '{"full_name":"Lia Logins"}');
insert into test.ids select 'Lia', id from public.profiles where auth_user_id = 'c5000000-0000-0000-0000-000000000001';
delete from public.account_notices where player_id = test.id('Lia');

-- A browser on Android logs in: bell + email alert.
insert into auth.sessions (id, user_id, user_agent, ip) values
  ('c5000000-0000-0000-0000-00000000aa01', 'c5000000-0000-0000-0000-000000000001',
   'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', '10.0.0.1');
select test.eq((select count(*) from public.notifications where player_id = test.id('Lia') and kind = 'account_changed'
                  and title = 'New login: Chrome on Android' and link = '/profile/logins'), 1::bigint, 'bell alert names the device');
select test.eq((select count(*) from public.account_notices where player_id = test.id('Lia') and kind = 'new_login'
                  and detail = 'Chrome on Android' and emails = array['lia@example.com']), 1::bigint, 'email alert queued');
select test.eq((select count(*) from public.notifications where player_id = test.id('Lia')), 1::bigint,
               'one bell item per login (no "An email was added")');
-- The same browser again within a day (a re-confirm): no second alert.
insert into auth.sessions (id, user_id, user_agent, ip) values
  ('c5000000-0000-0000-0000-00000000aa02', 'c5000000-0000-0000-0000-000000000001',
   'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', '10.0.0.1');
select test.eq((select count(*) from public.account_notices where player_id = test.id('Lia') and kind = 'new_login'), 1::bigint, 'same device: no new alert');
-- The app logs in (a phone app has no browser name).
insert into auth.sessions (id, user_id, user_agent, ip) values
  ('c5000000-0000-0000-0000-00000000bb01', 'c5000000-0000-0000-0000-000000000001', 'okhttp/4.12.0', '10.0.0.9');
select test.eq((select count(*) from public.notifications where player_id = test.id('Lia') and title = 'New login: the CricSplit app'),
               1::bigint, 'app login alert');

-- Each says what it is. The newer browser login replaces the older one.
set role authenticated;
select test.as_session('c5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-00000000aa01');
select test.eq(public.claim_session('web') ->> 'ended', 'false', 'first browser claims');
select test.as_session('c5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-00000000bb01');
select test.eq(public.claim_session('app') ->> 'ended', 'false', 'app claims');
reset role;
update auth.sessions set created_at = now() + interval '1 second' where id = 'c5000000-0000-0000-0000-00000000aa02';
set role authenticated;
select test.as_session('c5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-00000000aa02');
select test.eq(public.claim_session('web') ->> 'ended', 'false', 'second browser claims');
select test.eq((select count(*) from public.my_logins()), 2::bigint, 'two logins left: this browser and the app');
select test.eq((select kind from public.my_logins() where this_one), 'web', 'this one is the browser');
-- The old browser is out at once, whatever its token says.
select test.as_session('c5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-00000000aa01');
select test.eq(public.me(), null::uuid, 'ended login can do nothing');
select test.eq(public.claim_session('web') ->> 'ended', 'true', 'ended login is told so');
-- An older login claiming after a newer one is the one that goes.
reset role;
insert into auth.sessions (id, user_id, user_agent, created_at) values
  ('c5000000-0000-0000-0000-00000000bb00', 'c5000000-0000-0000-0000-000000000001', 'okhttp/4.12.0', now() - interval '1 hour');
set role authenticated;
select test.as_session('c5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-00000000bb00');
select test.eq(public.claim_session('app') ->> 'ended', 'true', 'older app login loses to the newer one');
reset role;
select test.eq((select count(*) from auth.sessions where id = 'c5000000-0000-0000-0000-00000000bb00'), 0::bigint, 'and is ended');
set role authenticated;
-- Log out everywhere: every other login ends; this one carries on.
select test.as_session('c5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-00000000aa02');
select test.eq(public.log_out_everywhere(), 1, 'the other login (the app) ended');
select test.eq(public.me() is not null, true, 'this one carries on');
select test.eq((select count(*) from public.my_logins()), 1::bigint, 'only this login left');
-- Strangers can't use any of it.
reset role;
set role anon;
select test.expect_error($q$select public.claim_session('web')$q$, 'permission denied');
select test.expect_error($q$select public.log_out_everywhere()$q$, 'permission denied');
select test.expect_error($q$select * from public.session_logins$q$, 'permission denied');
select test.expect_error($q$select * from public.email_checks$q$, 'permission denied');
reset role;
-- The email alert carries the device.
select test.eq((select count(*) from public.claim_account_notices(:'server_key') where kind = 'new_login' and detail = 'Chrome on Android'),
               1::bigint, 'notice list gives the device');

-- ---------------------------------------------------------------------------
-- 6. A number unused for 6 months: email code first
-- ---------------------------------------------------------------------------
insert into auth.users (id, phone, phone_confirmed_at, email, email_confirmed_at, created_at, raw_user_meta_data) values
  ('c6000000-0000-0000-0000-000000000001', '919600400001', now(), 'old@example.com', now(), now() - interval '2 years', '{"full_name":"Dora Dormant"}'),
  ('c6000000-0000-0000-0000-000000000002', '919600400002', now(), null, null, now() - interval '2 years', '{"full_name":"Nemo Noemail"}');
update public.login_security set last_active_at = now() - interval '7 months'
 where auth_user_id in ('c6000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000002');
insert into public.login_security (auth_user_id, last_active_at) values ('c6000000-0000-0000-0000-000000000002', now() - interval '7 months')
on conflict (auth_user_id) do update set last_active_at = excluded.last_active_at;
insert into auth.sessions (id, user_id, user_agent) values
  ('c6000000-0000-0000-0000-00000000aa01', 'c6000000-0000-0000-0000-000000000001', 'Mozilla/5.0 (iPhone) Safari/604.1'),
  ('c6000000-0000-0000-0000-00000000aa02', 'c6000000-0000-0000-0000-000000000002', 'Mozilla/5.0 (iPhone) Safari/604.1');
set role authenticated;
select test.as_session('c6000000-0000-0000-0000-000000000002', 'c6000000-0000-0000-0000-00000000aa02');
select test.eq(public.me() is not null, true, 'no email on file: nothing to check (the alert still goes)');
select test.as_session('c6000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-00000000aa01');
select test.eq(public.me(), null::uuid, 'unused 6 months: blocked until the email code');
select test.eq(public.claim_session('web') ->> 'check', 'dormant', 'the screen is told why');
select test.eq(public.my_email_check() ->> 'email', public.mask_email('old@example.com'), 'masked email shown');
select test.eq(public.verify_email_check('123456'), 'none', 'no code asked for yet');
select test.expect_error($q$select * from public.start_email_check('wrong')$q$, 'not allowed');
create temp table dora_code as select * from public.start_email_check(:'server_key');
select test.eq((select reason || '/' || email from dora_code), 'dormant/old@example.com', 'code goes to the old email');
select test.expect_error(format($q$select * from public.start_email_check(%L)$q$, :'server_key'), 'wait a minute');
select test.eq(public.verify_email_check(case when (select code from dora_code) = '000000' then '111111' else '000000' end), 'wrong', 'wrong code');
select test.eq(public.me(), null::uuid, 'still blocked');
select test.eq(public.verify_email_check((select code from dora_code)), 'ok', 'right code');
select test.eq(public.me() is not null, true, 'in after the email code');
select test.eq(public.my_email_check() ->> 'needed', null::text, 'nothing left to check');
-- Five wrong tries use up a code.
reset role;
insert into auth.users (id, phone, phone_confirmed_at, email, email_confirmed_at, created_at) values
  ('c6000000-0000-0000-0000-000000000003', '919600400003', now(), 'tries@example.com', now(), now() - interval '2 years');
insert into public.login_security (auth_user_id, last_active_at) values ('c6000000-0000-0000-0000-000000000003', now() - interval '8 months')
on conflict (auth_user_id) do update set last_active_at = excluded.last_active_at;
insert into auth.sessions (id, user_id) values ('c6000000-0000-0000-0000-00000000aa03', 'c6000000-0000-0000-0000-000000000003');
insert into test.ids select 'Tries', id from public.profiles where auth_user_id = 'c6000000-0000-0000-0000-000000000003';
set role authenticated;
select test.as_session('c6000000-0000-0000-0000-000000000003', 'c6000000-0000-0000-0000-00000000aa03');
create temp table tries_code as select * from public.start_email_check(:'server_key');
do $$
declare i int; v_wrong text := case when (select code from tries_code) = '000000' then '111111' else '000000' end;
begin
  for i in 1..5 loop perform test.eq(public.verify_email_check(v_wrong), 'wrong', 'wrong ' || i); end loop;
end $$;
select test.eq(public.verify_email_check((select code from tries_code)), 'too_many', 'locked after 5 wrong tries');
-- The admin can let him in after checking by other means.
select test.login(test.id('auth_aman'));
select public.admin_clear_email_check(test.id('Tries'));
select test.as_session('c6000000-0000-0000-0000-000000000003', 'c6000000-0000-0000-0000-00000000aa03');
select test.eq(public.me() is not null, true, 'admin let him in');
reset role;

-- ---------------------------------------------------------------------------
-- 7. The admin: an email code on each new login
-- ---------------------------------------------------------------------------
insert into auth.users (id, phone, phone_confirmed_at, email, email_confirmed_at, created_at, raw_user_meta_data) values
  ('c7000000-0000-0000-0000-000000000001', '919600500001', now(), 'boss@example.com', now(), now() - interval '1 year', '{"full_name":"Ada Admin"}');
update public.profiles set is_admin = true where auth_user_id = 'c7000000-0000-0000-0000-000000000001';
insert into auth.sessions (id, user_id, user_agent, ip) values
  ('c7000000-0000-0000-0000-00000000aa01', 'c7000000-0000-0000-0000-000000000001', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', '10.1.1.1');
set role authenticated;
select test.as_session('c7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-00000000aa01');
select test.eq(public.is_admin(), false, 'fresh WhatsApp code alone isn''t enough');
select test.eq(public.admin_check() ->> 'email_ok', 'false', 'admin page asks for the email code');
select test.expect_error($q$select * from public.admin_teams()$q$, 'admins only');
create temp table ada_code as select * from public.start_email_check(:'server_key');
select test.eq((select reason from ada_code), 'admin', 'admin code');
select test.eq(public.verify_email_check((select code from ada_code)), 'ok', 'admin enters it');
select test.eq(public.is_admin(), true, 'admin powers on');
-- A fresh login needs its own email code, even on the same phone and network (owner, 25 Dec 2026).
reset role;
insert into auth.sessions (id, user_id, user_agent, ip) values
  ('c7000000-0000-0000-0000-00000000aa02', 'c7000000-0000-0000-0000-000000000001', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', '10.1.1.1');
set role authenticated;
select test.as_session('c7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-00000000aa02');
select test.eq(public.is_admin(), false, 'a fresh login on the same browser needs its own email code');
select public.start_admin_reconfirm();   -- not checked itself, so it has nothing to pass on
reset role;
select test.eq((select count(*) from public.email_checks where reconfirm_until is not null), 0::bigint, 'an unchecked login can''t start a re-confirm');
-- Re-confirming the WhatsApp code from the checked login keeps the check, counted from the emailed code.
update public.email_checks set passed_at = now() - interval '5 hours' where session_id = 'c7000000-0000-0000-0000-00000000aa01';
set role authenticated;
select test.as_session('c7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-00000000aa01');
select public.start_admin_reconfirm();
reset role;
insert into auth.sessions (id, user_id, user_agent, ip) values
  ('c7000000-0000-0000-0000-00000000aa03', 'c7000000-0000-0000-0000-000000000001', 'Mozilla/5.0 (Macintosh) Safari/605.1', '10.9.9.9'),
  ('c7000000-0000-0000-0000-00000000aa04', 'c7000000-0000-0000-0000-000000000001', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', '10.1.1.1'),
  ('c7000000-0000-0000-0000-00000000aa05', 'c7000000-0000-0000-0000-000000000001', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', '10.1.1.1');
select test.eq((select passed_at < now() - interval '4 hours' from public.email_checks where session_id = 'c7000000-0000-0000-0000-00000000aa04'),
               true, 'the 12 hours still count from the emailed code');
set role authenticated;
select test.as_session('c7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-00000000aa04');
select test.eq(public.is_admin(), true, 're-confirming keeps the email check');
select test.as_session('c7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-00000000aa03');
select test.eq(public.is_admin(), false, 'new device needs its own email code');
select test.as_session('c7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-00000000aa05');
select test.eq(public.is_admin(), false, 'one re-confirm passes the check on once');
-- 12 hours after the emailed code, re-confirming asks for it again.
reset role;
update public.email_checks set passed_at = now() - interval '13 hours' where session_id = 'c7000000-0000-0000-0000-00000000aa04';
set role authenticated;
select test.as_session('c7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-00000000aa04');
select public.start_admin_reconfirm();
reset role;
insert into auth.sessions (id, user_id, user_agent, ip) values
  ('c7000000-0000-0000-0000-00000000aa06', 'c7000000-0000-0000-0000-000000000001', 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0', '10.1.1.1');
set role authenticated;
select test.as_session('c7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-00000000aa06');
select test.eq(public.is_admin(), false, 'after 12 hours the email code is asked again');
-- A player can't start an admin code.
select test.as_session('c2000000-0000-0000-0000-000000000002', null);
select test.expect_error(format($q$select * from public.start_email_check(%L)$q$, :'server_key'), 'nothing to confirm');
reset role;

\echo 'account_safety_test.sql: all checks passed'
