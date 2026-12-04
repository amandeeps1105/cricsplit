-- Section Q (3 Dec 2026): Last seen (and its admin switch) and WhatsApp delivery ticks.
-- Runs after pay_qr_test.sql (uses the test helpers and the admin login auth_aman).
\set QUIET on
set client_min_messages = warning;
select decrypted_secret as server_key from vault.decrypted_secrets where name = 'cricsplit_cron_key' \gset

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9b00000-0000-0000-0000-000000000001', '919300910001', now(), now() - interval '3 days', '{"full_name":"Seen Captain"}'),
  ('c9b00000-0000-0000-0000-000000000002', '919300910002', now(), now() - interval '3 days', '{"full_name":"Seen Treasurer"}'),
  ('c9b00000-0000-0000-0000-000000000003', '919300910003', now(), now() - interval '3 days', '{"full_name":"Seen Player"}'),
  ('c9b00000-0000-0000-0000-000000000004', '919300910004', now(), now() - interval '3 days', '{"full_name":"Other Captain"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9b00000-%';

set role authenticated;
select test.login('c9b00000-0000-0000-0000-000000000001');
insert into test.ids select 'team_seen', public.create_team('Seen XI');
select public.add_player(test.id('team_seen'), 'Seen Treasurer', '9300910002');
select public.add_player(test.id('team_seen'), 'Seen Player', '9300910003');
select public.add_player(test.id('team_seen'), 'Never Seen', '9300910005');
select test.give_upi(test.id('Seen_Treasurer'), 'seen@okaxis');
select public.set_treasurer(test.id('team_seen'), test.id('Seen_Treasurer'));
select test.login('c9b00000-0000-0000-0000-000000000004');
insert into test.ids select 'team_other', public.create_team('Other XI');
reset role;

-- ---------------------------------------------------------------------------
-- Touching: at most once an hour, only the latest time kept.
-- ---------------------------------------------------------------------------
set role authenticated;
select test.login('c9b00000-0000-0000-0000-000000000003');
select public.touch_last_seen();
reset role;
select test.eq((select last_seen_at > now() - interval '1 minute' from public.profiles where id = test.id('Seen_Player')), true,
  'last seen: set on the first visit');
update public.profiles set last_seen_at = now() - interval '30 minutes' where id = test.id('Seen_Player');
set role authenticated;
select public.touch_last_seen();
reset role;
select test.eq((select last_seen_at < now() - interval '29 minutes' from public.profiles where id = test.id('Seen_Player')), true,
  'last seen: not written again within the hour');
update public.profiles set last_seen_at = now() - interval '2 hours' where id = test.id('Seen_Player');
set role authenticated;
select public.touch_last_seen();
-- Nobody reads it from the table.
select test.expect_error($q$select last_seen_at from public.profiles limit 1$q$, 'permission denied');
reset role;
select test.eq((select last_seen_at > now() - interval '1 minute' from public.profiles where id = test.id('Seen_Player')), true,
  'last seen: written again after an hour');
set role anon;
select test.expect_error($q$select public.touch_last_seen()$q$, 'permission denied');
reset role;

-- ---------------------------------------------------------------------------
-- The switch: off by default on a new install; only the admin flips it.
-- ---------------------------------------------------------------------------
select test.eq((select count(*)::int from public.app_settings where key = 'last_seen_captains'), 1, 'switch: exists');
update public.app_settings set on_value = false where key = 'last_seen_captains';
set role authenticated;
select test.login('c9b00000-0000-0000-0000-000000000001');
select test.expect_error($q$select public.admin_set_switch('last_seen_captains', true)$q$, 'admins only');

-- Off: captains and treasurers see nothing.
select test.eq((select count(*)::int from public.team_last_seen(test.id('team_seen'))), 0, 'switch off: captain sees nothing');
select test.login('c9b00000-0000-0000-0000-000000000002');
select test.eq((select count(*)::int from public.team_last_seen(test.id('team_seen'))), 0, 'switch off: treasurer sees nothing');
reset role;
set role anon;
select test.eq(public.last_seen_shared(), false, 'switch off: the Privacy page says nothing');
reset role;

-- On.
set role authenticated;
select test.login(test.id('auth_aman'));
select public.admin_set_switch('last_seen_captains', true);
reset role;
set role anon;
select test.eq(public.last_seen_shared(), true, 'switch on: the Privacy page says so');
reset role;
set role authenticated;
select test.login('c9b00000-0000-0000-0000-000000000001');
select test.eq((select last_seen > now() - interval '1 minute' from public.team_last_seen(test.id('team_seen'))
                 where player_id = test.id('Seen_Player')), true, 'switch on: captain sees his player''s last seen');
select test.eq((select count(*)::int from public.team_last_seen(test.id('team_seen'))
                 where player_id = (select id from public.profiles where full_name = 'Never Seen')), 0,
  'switch on: nothing for a player who never logged in');
select test.eq((select last_seen is not null from public.team_last_seen(test.id('team_seen'))
                 where player_id = test.id('Seen_Treasurer')), true, 'switch on: before any visit, his last login');
select test.eq((select count(*)::int from public.team_last_seen(test.id('team_other'))), 0, 'switch on: never another team''s');
select test.login('c9b00000-0000-0000-0000-000000000002');
select test.eq((select count(*)::int from public.team_last_seen(test.id('team_seen'))) >= 2, true, 'switch on: treasurer sees it');
select test.login('c9b00000-0000-0000-0000-000000000003');
select test.eq((select count(*)::int from public.team_last_seen(test.id('team_seen'))), 0, 'switch on: players never see it');
select test.login('c9b00000-0000-0000-0000-000000000004');
select test.eq((select count(*)::int from public.team_last_seen(test.id('team_seen'))), 0, 'switch on: another captain sees nothing');

-- Admin → Players: last seen, sortable.
select test.login(test.id('auth_aman'));
select test.eq((select last_active > now() - interval '1 minute' from public.admin_players('Seen Player')), true,
  'admin: Players shows last seen');
select test.eq((select full_name from public.admin_players('Seen', 'registered', null, 1, 0, 'name')), 'Seen Captain', 'admin: sort by name');
select test.eq((public.admin_overview() ->> 'active_players_7d')::int >= 1, true, 'admin: active this week');
select public.admin_set_switch('last_seen_captains', false);
reset role;
select test.eq((select on_value from public.app_settings where key = 'last_seen_captains'), false, 'switch: back off');

-- ---------------------------------------------------------------------------
-- Delivery ticks.
-- ---------------------------------------------------------------------------
set role authenticated;
select test.login('c9b00000-0000-0000-0000-000000000001');
select public.log_message('team_invite', test.id('Seen_Player'), test.id('team_seen'), 'sent', null, null, null, null, null, 'wamid.TICK1');
select public.log_message('team_invite', test.id('Seen_Treasurer'), test.id('team_seen'), 'sent', null, null, null, null, null, 'wamid.TICK2');
select test.expect_error($q$select public.whatsapp_status('wrong', 'wamid.TICK1', 'delivered')$q$, 'not allowed');
reset role;
set role anon;
select public.whatsapp_status(:'server_key', 'wamid.TICK1', 'delivered', now() - interval '1 minute');
select public.whatsapp_status(:'server_key', 'wamid.TICK2', 'read', now());
select public.whatsapp_status(:'server_key', 'wamid.TICK1', 'sent', now());
reset role;
select test.eq((select (delivered_at is not null)::text || ':' || (read_at is null)::text from public.message_log where meta_id = 'wamid.TICK1'),
  'true:true', 'ticks: delivered');
select test.eq((select (delivered_at is not null)::text || ':' || (read_at is not null)::text from public.message_log where meta_id = 'wamid.TICK2'),
  'true:true', 'ticks: read counts as delivered too');
set role anon;
select public.whatsapp_status(:'server_key', 'wamid.TICK1', 'delivered', now());
select public.whatsapp_undeliverable(:'server_key', 'wamid.TICK2', 131049);
select public.whatsapp_status(:'server_key', 'wamid.TICK2', 'read', now());
reset role;
select test.eq((select delivered_at < now() - interval '30 seconds' from public.message_log where meta_id = 'wamid.TICK1'), true,
  'ticks: the first delivered time stays');
select test.eq((select status from public.message_log where meta_id = 'wamid.TICK2'), 'failed', 'ticks: a failed message stays failed');

-- Account-change notices now keep Meta's id (and get ticks).
insert into public.account_notices (player_id, kind, claimed_at) values (test.id('Seen_Player'), 'upi_changed', now())
returning id as notice_id \gset
set role anon;
select public.log_account_notice(:notice_id, 'whatsapp', 'sent', null, :'server_key', 'wamid.NOTICE1');
select public.whatsapp_status(:'server_key', 'wamid.NOTICE1', 'read', now());
reset role;
select test.eq((select template || ':' || (read_at is not null)::text from public.message_log where meta_id = 'wamid.NOTICE1'),
  'account_changed:true', 'ticks: account-change notices keep the id');

-- Admin → Messages.
set role authenticated;
select test.login(test.id('auth_aman'));
select test.eq((select read_at is not null from public.admin_messages(200, 0) where template = 'account_changed' and player_name = 'Seen Player'),
  true, 'admin messages: read time shown');
select test.eq((select delivered >= 2 and read >= 1 and failed >= 1 from public.admin_message_totals(30)), true, 'admin messages: totals');
select test.login('c9b00000-0000-0000-0000-000000000001');
select test.expect_error($q$select * from public.admin_message_totals(30)$q$, 'admins only');
reset role;

\echo 'last_seen_test.sql: all checks passed'
