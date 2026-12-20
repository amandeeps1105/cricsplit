-- Paying by QR (28 Nov 2026): UTR optional, and who gets the "match finalized" QR message.
-- Runs after reports_test.sql (uses the test helpers).
\set QUIET on
set client_min_messages = warning;
update public.app_settings set on_value = true;
-- Many tests give one person several teams: the one-team rule has its own test (launch_rules_test.sql, 37-launch-rules.spec.ts).
update public.app_settings set on_value = false where key = 'one_team_only';

insert into auth.users (id, phone, phone_confirmed_at, raw_user_meta_data) values
  ('c9a00000-0000-0000-0000-000000000001', '919300900001', now(), '{"full_name":"Qr Captain"}'),
  ('c9a00000-0000-0000-0000-000000000002', '919300900002', now(), '{"full_name":"Qr Player"}'),
  ('c9a00000-0000-0000-0000-000000000003', '919300900003', now(), '{"full_name":"Qr Late"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9a00000-%';

set role authenticated;
select test.login('c9a00000-0000-0000-0000-000000000001');
select public.update_my_profile('Qr Captain', 'qrcap@okaxis');
insert into test.ids select 'team_qr', public.create_team('QR XI');
select public.add_player(test.id('team_qr'), 'Qr Player', '9300900002');
select public.add_player(test.id('team_qr'), 'Qr Late', '9300900003');
select public.add_player(test.id('team_qr'), 'Qr Newbie', '9300900004');
reset role;
insert into test.ids select 'Qr_Newbie', id from public.profiles where phone = '919300900004';
set role authenticated;
select test.login('c9a00000-0000-0000-0000-000000000001');
insert into test.ids select 'match_qr', public.create_match(test.id('team_qr'), current_date, 'Rivals', 'Main Ground',
  array[test.id('Qr_Captain'), test.id('Qr_Player'), test.id('Qr_Late'), test.id('Qr_Newbie')]);
select public.save_expense(null, test.id('match_qr'), 120000, 'ground', 'Ground fee', test.id('Qr_Captain'), 'all', '[]');

-- Not finalized yet: nobody is messaged.
select test.eq((select count(*)::int from public.match_due_message_data(test.id('match_qr'))), 0, 'qr message: not before finalizing');
select public.finalize_match(test.id('match_qr'));

-- After finalizing: players who logged in and owe; not the collector, not a player who never logged in.
select test.eq((select string_agg(first_name, ',' order by first_name) from public.match_due_message_data(test.id('match_qr'))),
  'Qr,Qr', 'qr message: the two players who logged in');
select test.eq((select count(*)::int from public.match_due_message_data(test.id('match_qr')) where player_id = test.id('Qr_Newbie')), 0,
  'qr message: not to a player who never logged in');
select test.eq((select count(*)::int from public.match_due_message_data(test.id('match_qr')) where player_id = test.id('Qr_Captain')), 0,
  'qr message: not to the collector');
select test.eq((select share_paise::text || ':' || owed_paise::text || ':' || payee_upi || ':' || team_name || ':' || opponent
                  from public.match_due_message_data(test.id('match_qr')) where player_id = test.id('Qr_Player')),
  '30000:30000:qrcap@okaxis:QR XI:Rivals', 'qr message: share, what he owes, the real UPI ID (for the QR only), team and opponent');
select test.eq((select pay_ref from public.match_due_message_data(test.id('match_qr')) where player_id = test.id('Qr_Player'))
                 ~ '^CS-[0-9A-F]{6}$', true, 'qr message: his payment reference');

-- Only the captain/treasurer (or admin) can get it.
select test.login('c9a00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select * from public.match_due_message_data(%L)$q$, test.id('match_qr')), 'not allowed');

-- The UTR is checked when given. Since section T (5 Dec) a UPI claim needs a screenshot or a UTR
-- (screenshot cases: payment_proof_test.sql).
select test.expect_error(format($q$select public.claim_payment(%L, 10000, 'upi', 'gpay', '123')$q$, test.id('team_qr')), '12-digit');
select test.expect_error(format($q$select public.claim_payment(%L, 10000, 'upi', 'phonepe', null)$q$, test.id('team_qr')),
  'Add your payment screenshot, or the UTR');
select test.expect_error(format($q$select public.claim_payment(%L, 5000, 'upi', 'gpay', '  ')$q$, test.id('team_qr')),
  'Add your payment screenshot, or the UTR');
select public.claim_payment(test.id('team_qr'), 10000, 'upi', 'phonepe', '612300000001');
select public.claim_payment(test.id('team_qr'), 5000, 'upi', 'gpay', '612300000002');
reset role;
select test.eq((select count(*)::int from public.payments where team_id = test.id('team_qr') and method = 'upi' and status = 'claimed'),
  2, 'UPI claim with a UTR is saved In Review');
select test.eq((select pay_ref is not null from public.payments where team_id = test.id('team_qr') and pay_app = 'phonepe'), true,
  'UPI claim gets its reference');
set role authenticated;

-- What's In Review counts: he now owes ₹150; once messaged, not again.
select test.login('c9a00000-0000-0000-0000-000000000001');
select test.eq((select owed_paise from public.match_due_message_data(test.id('match_qr')) where player_id = test.id('Qr_Player')),
  15000::bigint, 'qr message: In Review payments are taken off');
select public.log_message('match_due', test.id('Qr_Player'), test.id('team_qr'), 'sent', null, test.id('match_qr'));
select test.eq((select count(*)::int from public.match_due_message_data(test.id('match_qr')) where player_id = test.id('Qr_Player')), 0,
  'qr message: once per player and match');
select public.log_message('match_due', test.id('Qr_Late'), test.id('team_qr'), 'failed', 'x', test.id('match_qr'));
select test.eq((select count(*)::int from public.match_due_message_data(test.id('match_qr')) where player_id = test.id('Qr_Late')), 1,
  'qr message: a failed one may be tried again');
reset role;

\echo 'pay_qr_test.sql: all checks passed'
