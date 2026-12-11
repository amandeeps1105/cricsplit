-- Advance switch, UPI pay-back screenshot, and the WhatsApp data after a recorded payment (11 Dec 2026).
-- Runs after waiver_reasons_test.sql (uses the test helpers).
\set QUIET on
set client_min_messages = warning;

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9e00000-0000-0000-0000-000000000001', '919300940001', now(), now(), '{"full_name":"Adv Captain"}'),
  ('c9e00000-0000-0000-0000-000000000002', '919300940002', now(), now(), '{"full_name":"Adv Ravi"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9e00000-%';

-- Earlier test files switch everything on; start from the real default (off).
update public.app_settings set on_value = false where key = 'advance_open';
select test.eq(public.advance_allowed(), false, 'advance: off');

set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
insert into test.ids select 'team_adv', public.create_team('Advance XI');
select public.add_player(test.id('team_adv'), 'Adv Ravi', '9300940002');
insert into test.ids select 'Adv_Sam', public.add_player(test.id('team_adv'), 'Adv Sam', '9300940003');
-- Two matches: ₹300 each for the older one, ₹200 each for the newer one. The captain paid both.
insert into test.ids select 'm_old', public.create_match(test.id('team_adv'), current_date - 7, 'Old CC', 'Ground 1',
  array[test.id('Adv_Captain'), test.id('Adv_Ravi'), test.id('Adv_Sam')]);
select public.save_expense(null, test.id('m_old'), 90000, 'ground', null, test.id('Adv_Captain'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('m_old'));
insert into test.ids select 'm_new', public.create_match(test.id('team_adv'), current_date, 'New CC', 'Ground 2',
  array[test.id('Adv_Captain'), test.id('Adv_Ravi'), test.id('Adv_Sam')]);
select public.save_expense(null, test.id('m_new'), 60000, 'ground', null, test.id('Adv_Captain'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('m_new'));

-- Switch off: no more than what's owed (₹500), from the captain or the player.
select test.expect_error(format($q$select public.record_payment(%L, %L, 60000, 'in', 'cash', now())$q$, test.id('team_adv'), test.id('Adv_Ravi')),
  'Adv owes ₹500. Advance payments are switched off, so record ₹500 or less');
select test.login('c9e00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select public.claim_payment(%L, 60000, 'cash', null, null)$q$, test.id('team_adv')),
  'You owe ₹500 right now. Paying in advance is switched off');
insert into test.ids select 'claim_200', public.claim_payment(test.id('team_adv'), 20000, 'cash', null, null);

-- What's In Review counts as paid.
select test.login('c9e00000-0000-0000-0000-000000000001');
select test.expect_error(format($q$select public.record_payment(%L, %L, 40000, 'in', 'cash', now())$q$, test.id('team_adv'), test.id('Adv_Ravi')),
  'record ₹300 or less');
insert into test.ids select 'rec_300', public.record_payment(test.id('team_adv'), test.id('Adv_Ravi'), 30000, 'in', 'cash', now());
select test.expect_error(format($q$select public.record_payment(%L, %L, 100, 'in', 'cash', now())$q$, test.id('team_adv'), test.id('Adv_Ravi')),
  'In Review. Approve that payment instead');

-- The message data: ₹300 cleared the older match only (oldest first); nothing left once the claim counts.
select test.eq((select jsonb_array_length(matches) from public.recorded_payment_message_data(test.id('rec_300'))), 1, 'message: one match cleared');
select test.eq((select matches->0->>'opponent' from public.recorded_payment_message_data(test.id('rec_300'))), 'Old CC', 'message: the older match');
select test.eq((select left_paise from public.recorded_payment_message_data(test.id('rec_300'))), 0::bigint, 'message: nothing left to pay');
select test.eq((select direction || '/' || method || '/' || recorder_name || '/' || first_name || '/' || team_name
                  from public.recorded_payment_message_data(test.id('rec_300'))), 'in/cash/Adv/Adv/Advance XI', 'message: words');
select test.eq((select phone from public.recorded_payment_message_data(test.id('rec_300'))) is not null, true, 'message: has the number to send to');

-- Sam pays everything at once: both matches named, oldest first.
insert into test.ids select 'rec_sam', public.record_payment(test.id('team_adv'), test.id('Adv_Sam'), 50000, 'in', 'upi', now());
select test.eq((select jsonb_array_length(matches) from public.recorded_payment_message_data(test.id('rec_sam'))), 2, 'message: two matches cleared');
select test.eq((select matches->1->>'opponent' from public.recorded_payment_message_data(test.id('rec_sam'))), 'New CC', 'message: newest last');

-- Only the captain/treasurer who recorded it; never for a player's own claim.
select test.expect_error(format($q$select * from public.recorded_payment_message_data(%L)$q$, test.id('claim_200')), 'who recorded it');
select test.login('c9e00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select * from public.recorded_payment_message_data(%L)$q$, test.id('rec_300')), 'who recorded it');
-- The guard itself is internal.
select test.expect_error(format($q$select public.check_advance(%L, %L, 1, true)$q$, test.id('team_adv'), test.id('Adv_Ravi')), 'permission denied');

-- Approved: he owes nothing now.
select test.login('c9e00000-0000-0000-0000-000000000001');
select public.confirm_payment(test.id('claim_200'));
select test.expect_error(format($q$select public.record_payment(%L, %L, 100, 'in', 'cash', now())$q$, test.id('team_adv'), test.id('Adv_Ravi')),
  'Adv doesn''t owe anything right now. Advance payments are switched off');
select test.login('c9e00000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select public.claim_payment(%L, 100, 'cash', null, null)$q$, test.id('team_adv')),
  'You don''t owe anything right now, and paying in advance is switched off');

-- Switch on: extra money is fine again, kept as credit (no match named).
reset role;
update public.app_settings set on_value = true where key = 'advance_open';
set role authenticated;
select test.login('c9e00000-0000-0000-0000-000000000001');
insert into test.ids select 'rec_credit', public.record_payment(test.id('team_adv'), test.id('Adv_Ravi'), 10000, 'in', 'cash', now());
select test.eq((select jsonb_array_length(matches) from public.recorded_payment_message_data(test.id('rec_credit'))), 0, 'message: credit clears no match');

-- Paying back by UPI needs the screenshot; cash doesn't. The message says what the team still owes.
select test.expect_error(format($q$select public.record_payment(%L, %L, 10000, 'out', 'upi', now())$q$, test.id('team_adv'), test.id('Adv_Ravi')),
  'Add the screenshot of the UPI payment you sent');
insert into test.ids select 'out_cash', public.record_payment(test.id('team_adv'), test.id('Adv_Ravi'), 4000, 'out', 'cash', now());
select test.eq((select direction || '/' || method from public.recorded_payment_message_data(test.id('out_cash'))), 'out/cash', 'message: pay-back by cash');
select test.eq((select owed_back_paise from public.recorded_payment_message_data(test.id('out_cash'))), 6000::bigint, 'message: team still owes ₹60');
select test.eq((select proof_path from public.recorded_payment_message_data(test.id('out_cash'))), null::text, 'message: no screenshot for cash');

-- The log takes the new templates.
select public.log_message('payment_recorded', test.id('Adv_Ravi'), test.id('team_adv'), 'sent');
select public.log_message('money_sent', test.id('Adv_Ravi'), test.id('team_adv'), 'sent');
select public.log_message('money_sent_screenshot', test.id('Adv_Ravi'), test.id('team_adv'), 'sent');
reset role;
select test.eq((select count(*)::int from public.message_log where team_id = test.id('team_adv')), 3, 'log: new templates accepted');

\echo 'advance_switch_test.sql: all checks passed'
