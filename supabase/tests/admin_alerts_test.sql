-- The admin hears about team requests by email and WhatsApp; one email, one account (owner, 1 Jan 2027).
\set QUIET on
set client_min_messages = warning;
reset role;
select decrypted_secret as server_key from vault.decrypted_secrets where name = 'cricsplit_cron_key' \gset
update public.app_settings set on_value = false where key = 'teams_open';
delete from public.team_start_requests;
delete from public.account_notices where kind like 'admin%';
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('ca000000-0000-0000-0000-000000000001', '919306610001', now(), now(), '{"full_name":"Alok Alert"}'),
  ('ca000000-0000-0000-0000-000000000002', '919306610002', now(), now(), '{"full_name":"Bina Alert"}'),
  ('ca000000-0000-0000-0000-000000000003', '919306610003', now(), now(), '{"full_name":"Chirag Alert"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'ca000000-%';
update public.profiles set history_consent_at = now() where auth_user_id::text like 'ca000000-%';
update auth.users set email = 'the.admin@example.com', email_confirmed_at = now()
 where id = (select auth_user_id from public.profiles where is_admin and deleted_at is null order by created_at limit 1);

set role authenticated;
select test.login('ca000000-0000-0000-0000-000000000001');
select test.eq(public.ask_to_start_team('Alert One XI', 'Delhi', 15, 'friend'), 'pending', 'asked');

-- The person who asked can't read the admin's message, and nobody can without the server key.
select test.eq((select count(*) from public.claim_account_notices() where kind like 'admin%'), 0::bigint, 'not with his own notices');
select test.expect_error($q$select * from public.claim_admin_alerts(null)$q$, 'not allowed');
select test.expect_error($q$select * from public.claim_admin_alerts('guess')$q$, 'not allowed');
select test.expect_error($q$select public.cron_remind_team_requests('guess')$q$, 'not allowed');
select test.login(test.id('tr_admin'));
select test.expect_error($q$select * from public.claim_admin_alerts(null)$q$, 'not allowed');
reset role;
-- The old claim with the server key (a website from before this change) leaves it alone.
select test.eq((select count(*) from public.claim_account_notices(:'server_key') where kind like 'admin%'), 0::bigint, 'an older website never gets it');

-- Its own message is still waiting: the daily run doesn't add a second one.
select test.eq(public.cron_remind_team_requests(:'server_key'), 0, 'not twice');
create temp table got as select * from public.claim_admin_alerts(:'server_key');
select test.eq((select count(distinct player_id) from got), (select count(*) from public.profiles where is_admin and deleted_at is null), 'one per admin');
select test.eq((select detail::jsonb - 'id' - 'asked' from got limit 1), '{"who":"Alok Alert","team":"Alert One XI","city":"Delhi","players":15,"heard":"friend"}'::jsonb, 'what it says');
select test.eq((select count(*) from got where detail like '%9306610001%'), 0::bigint, 'never the number');
select test.eq((select count(*) from got where 'the.admin@example.com' = any (emails)), 1::bigint, 'to the admin''s confirmed email');
select test.eq((select count(*) from public.claim_admin_alerts(:'server_key')), 0::bigint, 'handed out once');
-- No second bell.
select test.eq((select count(*) from public.notifications where player_id = (select player_id from got limit 1) and title like '%Alert One XI%'), 1::bigint, 'one bell');

-- The email failed: today's run already brings it back.
select public.log_account_notice((select id from got limit 1), 'email', 'failed', 'x', :'server_key');
select test.eq((select admin_emailed_at from public.team_start_requests), null::timestamptz, 'failed: not counted as sent');
select test.eq(public.cron_remind_team_requests(:'server_key'), 1, 'a failed email is tried again by the daily run');
select test.eq(public.cron_remind_team_requests(:'server_key'), 1, 'run twice: still');
select test.eq((select count(*) from public.account_notices where kind = 'admin_requests_waiting' and claimed_at is null),
               (select count(*) from public.profiles where is_admin and deleted_at is null), 'run twice: one message');
delete from public.account_notices where kind = 'admin_requests_waiting';
select public.log_account_notice((select id from got limit 1), 'email', 'sent', null, :'server_key');
select test.eq((select admin_emailed_at is not null from public.team_start_requests), true, 'sent: remembered');
select test.eq((select string_agg(template || '/' || channel || '/' || status, ',' order by id) from public.message_log where template like 'admin%'),
               'admin_team_request/email/failed,admin_team_request/email/sent', 'logged under its own name');

-- Same day, email sent: no reminder. The next day: one, until it gets through.
select test.eq(public.cron_remind_team_requests(:'server_key'), 0, 'not on the same day');
update public.team_start_requests set asked_at = now() - interval '25 hours';
select test.eq(public.cron_remind_team_requests(:'server_key'), 1, 'the next day');
create temp table got2 as select * from public.claim_admin_alerts(:'server_key');
select test.eq((select detail::jsonb #>> '{list,0,team}' from got2 limit 1), 'Alert One XI', 'the list');
select public.log_account_notice((select id from got2 limit 1), 'email', 'failed', 'x', :'server_key');
select test.eq(public.cron_remind_team_requests(:'server_key'), 1, 'failed: again the day after');
create temp table got3 as select * from public.claim_admin_alerts(:'server_key');
select public.log_account_notice((select id from got3 limit 1), 'email', 'sent', null, :'server_key');
select test.eq(public.cron_remind_team_requests(:'server_key'), 0, 'got through: once');

-- Answered before the message went out: it doesn't go. "Not yet" isn't reminded about.
set role authenticated;
select test.login('ca000000-0000-0000-0000-000000000002');
select public.ask_to_start_team('Alert Two XI', 'Pune', 12, 'search');
reset role;
update public.team_start_requests set status = 'waitlisted', decided_at = now() where team_name = 'Alert Two XI';
select test.eq((select count(*) from public.claim_admin_alerts(:'server_key')), 0::bigint, 'answered: nothing to tell');
update public.team_start_requests set asked_at = now() - interval '3 days' where team_name = 'Alert Two XI';
select test.eq(public.cron_remind_team_requests(:'server_key'), 0, 'not yet: no reminder');

-- A deleted person's name doesn't stay in the admin's messages.
update public.profiles set deletion_requested_at = now() where id = test.id('Alok_Alert');
select test.eq(public.try_complete_deletion(test.id('Alok_Alert')), true, 'deleted');
select test.eq((select count(*) from public.account_notices where detail like '%Alok Alert%'), 0::bigint, 'name gone');

-- Full-length names, 15 requests in one email: it fits.
select test.eq(length(jsonb_build_object('n', 99, 'list', (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'who', repeat('w', 50), 'team', repeat('t', 40),
  'city', repeat('c', 40), 'players', 200, 'heard', 'whatsapp', 'asked', now())) from generate_series(1, 15)))::text) <= 6000, true, 'the list fits');

-- ---------------------------------------------------------------------------
-- One email, one account
-- ---------------------------------------------------------------------------
select test.eq(public.email_key(' R.Ah.Ul+cricket@GoogleMail.com '), 'rahul@gmail.com', 'one Gmail inbox');
select test.eq(public.email_key('r.ahul+x@example.com'), 'r.ahul+x@example.com', 'other providers: as written');
select test.eq(public.email_key('  '), null, 'nothing');
update auth.users set email = 'bina.alert@gmail.com', email_confirmed_at = now() where id = 'ca000000-0000-0000-0000-000000000002';
select test.expect_error($q$update auth.users set email_change = 'bina.alert@gmail.com' where id = 'ca000000-0000-0000-0000-000000000003'$q$, 'already belongs to another');
select test.expect_error($q$update auth.users set email_change = 'BinaAlert+two@gmail.com' where id = 'ca000000-0000-0000-0000-000000000003'$q$, 'already belongs to another');
select test.expect_error($q$update auth.users set email = 'binaalert@googlemail.com' where id = 'ca000000-0000-0000-0000-000000000003'$q$, 'already belongs to another');
select test.expect_error($q$insert into auth.users (email, email_confirmed_at) values ('b.i.n.a.alert@gmail.com', now())$q$, 'already belongs to another');
-- Two people ask for the same free email: asking blocks nobody, the first to confirm gets it.
update auth.users set email_change = 'shared@example.com' where id = 'ca000000-0000-0000-0000-000000000003';
insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at) values ('ca000000-0000-0000-0000-000000000004', '919306610004', now(), now());
update auth.users set email_change = 'Shared@example.com' where id = 'ca000000-0000-0000-0000-000000000004';
update auth.users set email = email_change, email_confirmed_at = now(), email_change = '' where id = 'ca000000-0000-0000-0000-000000000004';
select test.expect_error($q$update auth.users set email = email_change, email_confirmed_at = now(), email_change = '' where id = 'ca000000-0000-0000-0000-000000000003'$q$, 'already belongs to another');
-- Your own email again is fine, and so is logging in.
update auth.users set email_change = 'binaalert@gmail.com' where id = 'ca000000-0000-0000-0000-000000000002';
update auth.users set email_change = '', last_sign_in_at = now() where id = 'ca000000-0000-0000-0000-000000000002';

-- Why it was refused: only after a fresh login, and not without one.
set role authenticated;
select test.login('ca000000-0000-0000-0000-000000000003');
select test.eq(public.email_in_use('binaalert@gmail.com'), true, 'taken');
select test.eq(public.email_in_use('free@example.com'), false, 'free');
reset role;
update auth.users set last_sign_in_at = now() - interval '11 minutes' where id = 'ca000000-0000-0000-0000-000000000003';
set role authenticated;
select test.eq(public.email_in_use('binaalert@gmail.com'), false, 'an old login learns nothing');
reset role;
update auth.users set last_sign_in_at = now() where id = 'ca000000-0000-0000-0000-000000000003';
insert into public.rate_events (actor, action) select test.id('Chirag_Alert'), 'email_in_use' from generate_series(1, 20);
set role authenticated;
select test.expect_error($q$select public.email_in_use('free@example.com')$q$, 'too many tries');
select test.expect_error($q$select public.email_on_other_account('a@b.co', null)$q$, 'permission denied');
reset role;
select test.eq(has_function_privilege('anon', 'public.email_in_use(text)', 'execute'), false, 'visitors can''t ask');
update public.app_settings set on_value = true where key = 'teams_open';
