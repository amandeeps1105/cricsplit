-- Security round, group 3a (account standing): warnings, 14-day holds, bans, lifts.
-- Runs after account_safety_test.sql (uses its helpers: test.as_session, test.pid).
\set QUIET on
set client_min_messages = warning;
select decrypted_secret as server_key from vault.decrypted_secrets where name = 'cricsplit_cron_key' \gset

insert into auth.users (id, phone, phone_confirmed_at, email, email_confirmed_at, raw_user_meta_data) values
  ('c3000000-0000-0000-0000-000000000001', '919300700001', now(), 'cap.held@example.com', now(), '{"full_name":"Cap Held"}'),
  ('c3000000-0000-0000-0000-000000000002', '919300700002', now(), null, null, '{"full_name":"Tre Steady"}'),
  ('c3000000-0000-0000-0000-000000000003', '919300700003', now(), 'pat.banned@example.com', now(), '{"full_name":"Pat Banned"}'),
  ('c3000000-0000-0000-0000-000000000004', '919300700004', now(), null, null, '{"full_name":"Dev Alone"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles
 where auth_user_id::text like 'c3000000-%';

set role authenticated;
select test.login('c3000000-0000-0000-0000-000000000001');
insert into test.ids select 'team_st', public.create_team('Standing XI');
select public.add_player(test.id('team_st'), 'Tre Steady', '9300700002');
select public.add_player(test.id('team_st'), 'Pat Banned', '9300700003');
select test.give_upi(test.id('Tre_Steady'), 'tre@okaxis');
select public.set_treasurer(test.id('team_st'), test.id('Tre_Steady'));
select test.login('c3000000-0000-0000-0000-000000000004');
insert into test.ids select 'team_dv', public.create_team('Alone XI');
select public.add_player(test.id('team_dv'), 'Pat Banned', '9300700003');

-- ---------------------------------------------------------------------------
-- Only the admin; a reason is needed; admins can't be targeted.
-- ---------------------------------------------------------------------------
select test.expect_error(format($q$select public.admin_warn(%L, 'Rude to teammates')$q$, test.id('Pat_Banned')), 'admins only');
select test.expect_error(format($q$select * from public.admin_standings()$q$), 'admins only');
select test.login(test.id('auth_aman'));
select test.expect_error(format($q$select public.admin_warn(%L, 'no')$q$, test.id('Pat_Banned')), 'at least 5 characters');
select test.expect_error(format($q$select public.admin_warn(%L, 'Rude 😡 again')$q$, test.id('Pat_Banned')), 'no emojis');
select test.expect_error(format($q$select public.admin_hold(%L, 'Testing admins')$q$, public.me()), 'admin account');

-- ---------------------------------------------------------------------------
-- Warning: a record, an email notice and a bell item; nothing else changes.
-- ---------------------------------------------------------------------------
select public.admin_warn(test.id('Pat_Banned'), 'Rude to teammates in the group');
reset role;
select test.eq((select count(*)::int from public.account_notices where player_id = test.id('Pat_Banned') and kind = 'warning'
                and phones = '{}' and detail = 'Rude to teammates in the group'), 1, 'warning notice queued (email only)');
select test.eq((select count(*)::int from public.notifications where player_id = test.id('Pat_Banned') and title = 'A warning on your account'), 1,
  'warning in the bell');
select test.eq(public.standing_of(test.id('Pat_Banned')), 'ok', 'a warning changes nothing else');

-- ---------------------------------------------------------------------------
-- 14-day hold on a captain with a treasurer: the treasurer takes over.
-- ---------------------------------------------------------------------------
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq(public.admin_hold(test.id('Cap_Held'), 'Kept adding fake players') > now() + interval '13 days', true, 'hold is 14 days');
select test.expect_error(format($q$select public.admin_hold(%L, 'Again please')$q$, test.id('Cap_Held')), 'already on hold until');
reset role;
select test.eq((select captain_id from public.teams where id = test.id('team_st')), test.id('Tre_Steady'), 'treasurer is captain now');
select test.eq((select treasurer_id from public.teams where id = test.id('team_st')), null::uuid, 'no treasurer left');
select test.eq((select count(*)::int from public.notifications where player_id = test.id('Cap_Held') and title like 'Your account is on hold until%'), 1,
  'hold in the bell');

set role authenticated;
select test.login('c3000000-0000-0000-0000-000000000001');
select test.eq((select state from public.my_standing()), 'held', 'he sees his own hold');
select test.expect_error($q$select public.create_team('Escape XI')$q$, 'on hold until .*pay what you owe');
select test.expect_error(format($q$select public.update_my_profile('Cap Renamed', null, '{}')$q$), 'on hold until');
-- Paying and the bell still work.
select test.eq(public.claim_payment(test.id('team_st'), 50000, 'cash', null, null) is not null, true, 'a held player can still pay');
select public.mark_notifications_read(null, true);
-- Nobody can make him captain or treasurer while it lasts.
select test.login('c3000000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select public.transfer_captaincy(%L, %L)$q$, test.id('team_st'), test.id('Cap_Held')), 'can''t be captain');
select test.give_upi(test.id('Cap_Held'), 'capheld@okaxis');  -- so the hold is what stops it
select test.expect_error(format($q$select public.set_treasurer(%L, %L)$q$, test.id('team_st'), test.id('Cap_Held')), 'can''t be treasurer');
select public.create_match(test.id('team_st'), current_date, 'Rivals', 'Main Ground', array[test.id('Tre_Steady'), test.id('Pat_Banned')]) is not null;

-- A held captain with no treasurer: the team needs a captain (admin sees it).
select test.login(test.id('auth_aman'));
select public.admin_hold(test.id('Dev_Alone'), 'Abusive messages to players') is not null;
select test.eq((select count(*)::int from public.admin_attention() where title = 'Team needs a captain' and team_id = test.id('team_dv')), 1,
  'needs a captain');
select test.eq((select captain_standing from public.admin_team_list('all', 'Alone XI')), 'held', 'team list shows it');
select test.expect_error(format($q$select public.admin_set_captain(%L, %L)$q$, test.id('team_st'), test.id('Cap_Held')), 'can''t be captain');
select test.login('c3000000-0000-0000-0000-000000000004');
select test.expect_error(format($q$select public.add_player(%L, 'New Guy', '9300700009')$q$, test.id('team_dv')), 'on hold until');
select test.expect_error(format($q$select public.create_match(%L, current_date, 'X', 'Y', '{}')$q$, test.id('team_dv')), 'on hold until');

-- A hold that has run out ends by itself.
reset role;
update public.profiles set suspended_until = now() - interval '1 minute' where id = test.id('Dev_Alone');
set role authenticated;
select test.eq(public.add_player(test.id('team_dv'), 'New Guy', '9300700009') is not null, true, 'powers back after 14 days');

-- Lifting a hold early.
select test.login(test.id('auth_aman'));
select test.eq(public.admin_lift(test.id('Cap_Held'), 'Appeal by email, sorted out'), 'held', 'hold lifted');
select test.expect_error(format($q$select public.admin_lift(%L, 'Nothing to lift here')$q$, test.id('Cap_Held')), 'isn''t on hold or banned');
select test.login('c3000000-0000-0000-0000-000000000001');
select test.eq((select count(*)::int from public.my_standing()), 0, 'no hold now');
select test.eq(public.create_team('Back Again XI') is not null, true, 'can create again');

-- ---------------------------------------------------------------------------
-- Ban: logins end, no code, number held, dues stay; lift undoes it.
-- ---------------------------------------------------------------------------
reset role;
insert into auth.sessions (id, user_id) values ('c3000000-0000-0000-0000-0000000000aa', 'c3000000-0000-0000-0000-000000000003');
set role authenticated;
select test.login(test.id('auth_aman'));
select public.admin_ban(test.id('Pat_Banned'), 'Fake payment references, three times');
select test.expect_error(format($q$select public.admin_hold(%L, 'And a hold')$q$, test.id('Pat_Banned')), 'already banned');
select test.eq((select state from public.admin_standings() where player_id = test.id('Pat_Banned')), 'banned', 'admin list: banned');
select test.eq((select warnings from public.admin_standings() where player_id = test.id('Pat_Banned')), 1, 'admin list: 1 warning');
select test.eq((select count(*)::int from public.admin_player_standing(test.id('Pat_Banned'))), 2, 'history: warning + ban');
reset role;
select test.eq((select count(*)::int from auth.sessions where user_id = 'c3000000-0000-0000-0000-000000000003'), 0, 'logins ended');
select test.eq((select count(*)::int from public.held_numbers where fingerprint = public.phone_fingerprint('919300700003') and until = 'infinity'), 1,
  'number held');
select test.eq((select count(*)::int from public.notifications where player_id = test.id('Pat_Banned') and title like '%banned%'), 0, 'no bell for a ban');
select test.eq((select count(*)::int from public.account_notices where player_id = test.id('Pat_Banned') and kind = 'ban'), 1, 'ban email queued');
select test.eq(public.login_code_allowed('919300700003', :'server_key'), 'banned', 'no login code');
set role authenticated;
select test.as_session('c3000000-0000-0000-0000-000000000003', null);
select test.eq(public.me(), null::uuid, 'a banned account is nobody');
select test.eq(public.claim_session('web') ->> 'banned', 'true', 'the website is told');
select test.expect_error($q$select public.create_team('Banned XI')$q$, 'sign in first');

select test.login(test.id('auth_aman'));
select test.eq(public.admin_lift(test.id('Pat_Banned'), 'Appeal accepted after a call'), 'banned', 'ban lifted');
reset role;
select test.eq(public.login_code_allowed('919300700003', :'server_key'), 'ok', 'codes again');
select test.eq((select count(*)::int from public.held_numbers where fingerprint = public.phone_fingerprint('919300700003')), 0, 'number free');
select test.eq((select count(*)::int from public.account_notices where player_id = test.id('Pat_Banned') and kind = 'ban_lifted'), 1, 'lift email');

-- ---------------------------------------------------------------------------
-- Flags only (nothing happens by itself), and records go after 12 months.
-- ---------------------------------------------------------------------------
insert into public.code_sends (phone_hash)
select encode(extensions.digest('cricsplit-code:919300700002', 'sha256'), 'hex') from generate_series(1, 10);
select test.eq('Asked for 10+ login codes today' = any(public.standing_flags(test.id('Tre_Steady'))), true, 'login code flag');
select test.eq(public.standing_of(test.id('Tre_Steady')), 'ok', 'a flag changes nothing');
delete from public.code_sends;
update public.account_actions set created_at = now() - interval '13 months' where player_id = test.id('Cap_Held');
select test.eq(public.cron_forget_account_actions(:'server_key') >= 2, true, 'old records forgotten');
select test.eq((select count(*)::int from public.account_actions where player_id = test.id('Cap_Held')), 0, 'none left for him');
set role anon;
select test.expect_error(format($q$select public.cron_forget_account_actions('wrong')$q$), 'not allowed');
reset role;

\echo 'standing_test.sql: all checks passed'
