-- "Take it back" (16 Dec 2026): a player takes back his own payment while it's In Review.
-- Runs after approve_with_method_test.sql (uses the test helpers).
\set QUIET on
set client_min_messages = warning;

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9f10000-0000-0000-0000-000000000001', '919300960001', now(), now(), '{"full_name":"Back Captain"}'),
  ('c9f10000-0000-0000-0000-000000000002', '919300960002', now(), now(), '{"full_name":"Back Ravi"}'),
  ('c9f10000-0000-0000-0000-000000000003', '919300960003', now(), now(), '{"full_name":"Back Sam"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9f10000-%';

reset role;
update public.app_settings set on_value = false where key = 'advance_open';
set role authenticated;
select test.login('c9f10000-0000-0000-0000-000000000001');
insert into test.ids select 'team_back', public.create_team('Back XI');
select public.add_player(test.id('team_back'), 'Back Ravi', '9300960002');
select public.add_player(test.id('team_back'), 'Back Sam', '9300960003');
insert into test.ids select 'm_back', public.create_match(test.id('team_back'), current_date, 'Back CC', 'Ground 1',
  array[test.id('Back_Captain'), test.id('Back_Ravi'), test.id('Back_Sam')]);
select public.save_expense(null, test.id('m_back'), 90000, 'ground', null, test.id('Back_Captain'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('m_back'));

-- Ravi submits ₹300 by UPI with a UTR.
select test.login('c9f10000-0000-0000-0000-000000000002');
insert into test.ids select 'claim_back', public.claim_payment(test.id('team_back'), 30000, 'upi', 'gpay', '731612000001');

-- Nobody else can take it back: not a teammate, not the captain.
select test.login('c9f10000-0000-0000-0000-000000000003');
select test.expect_error(format($q$select public.take_back_payment(%L)$q$, test.id('claim_back')), 'only take back your own payment');
select test.login('c9f10000-0000-0000-0000-000000000001');
select test.expect_error(format($q$select public.take_back_payment(%L)$q$, test.id('claim_back')), 'only take back your own payment');

-- Ravi takes it back: still in the record, as taken back, with no late mark.
select test.login('c9f10000-0000-0000-0000-000000000002');
select public.take_back_payment(test.id('claim_back'));
select test.eq((select status::text || '/' || reject_kind || '/' || not_received::text from public.payments where id = test.id('claim_back')),
  'rejected/withdrawn/false', 'taken back: rejected as withdrawn, no late mark');
select test.eq((select reject_kind from public.payments where id = test.id('claim_back')), 'withdrawn', 'the player can read reject_kind');
-- Not twice.
select test.expect_error(format($q$select public.take_back_payment(%L)$q$, test.id('claim_back')), 'still In Review');
-- Home → Activity leaves it out.
select test.eq((select count(*) from public.my_activity(50) where amount_paise = 30000 and kind = 'not_received'), 0::bigint,
  'activity: taken back is not shown as not received');
-- He can send it again, with the same UTR.
insert into test.ids select 'claim_again', public.claim_payment(test.id('team_back'), 30000, 'upi', 'gpay', '731612000001');
select test.eq((select status::text from public.payments where id = test.id('claim_again')), 'claimed', 'sent again with the same UTR');

-- The collector was told in the bell; the player wasn't (he did it).
reset role;
select test.eq((select count(*) from public.notifications where kind = 'payment_taken_back' and player_id = test.id('Back_Captain')
                  and payment_id = test.id('claim_back')), 1::bigint, 'bell: captain told');
select test.eq((select count(*) from public.notifications where payment_id = test.id('claim_back') and player_id = test.id('Back_Ravi')
                  and kind in ('payment_taken_back', 'payment_not_received')), 0::bigint, 'bell: nothing to the player');
-- No late mark anywhere.
select test.eq((select count(*) from public.payments where player_id = test.id('Back_Ravi') and not_received), 0::bigint, 'no late mark');
set role authenticated;

-- The captain can't undo a taken-back payment.
select test.login('c9f10000-0000-0000-0000-000000000001');
select test.expect_error(format($q$select public.restore_payment(%L)$q$, test.id('claim_back')), 'took this payment back');

-- Once approved, it can't be taken back.
select public.confirm_payment(test.id('claim_again'));
select test.login('c9f10000-0000-0000-0000-000000000002');
select test.expect_error(format($q$select public.take_back_payment(%L)$q$, test.id('claim_again')), 'still In Review');

-- Something the captain recorded isn't the player's to take back.
select test.login('c9f10000-0000-0000-0000-000000000001');
reset role;
update public.app_settings set on_value = true where key = 'advance_open';
set role authenticated;
insert into test.ids select 'rec_back', public.record_payment(test.id('team_back'), test.id('Back_Sam'), 30000, 'in', 'cash', now());
select test.login('c9f10000-0000-0000-0000-000000000003');
select test.expect_error(format($q$select public.take_back_payment(%L)$q$, test.id('rec_back')), 'only take back your own payment');

reset role;

\echo 'take_back_test.sql: all checks passed'
