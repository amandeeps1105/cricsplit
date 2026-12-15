-- Approve a payment as paid another way (15 Dec 2026): confirm_payment's optional p_method.
-- Runs after advance_switch_test.sql (uses the test helpers).
\set QUIET on
set client_min_messages = warning;

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('c9f00000-0000-0000-0000-000000000001', '919300950001', now(), now(), '{"full_name":"Way Captain"}'),
  ('c9f00000-0000-0000-0000-000000000002', '919300950002', now(), now(), '{"full_name":"Way Ravi"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like 'c9f00000-%';

reset role;
update public.app_settings set on_value = false where key = 'advance_open';
set role authenticated;
select test.login('c9f00000-0000-0000-0000-000000000001');
insert into test.ids select 'team_way', public.create_team('Way XI');
select public.add_player(test.id('team_way'), 'Way Ravi', '9300950002');
insert into test.ids select 'm_way', public.create_match(test.id('team_way'), current_date, 'Way CC', 'Ground 1',
  array[test.id('Way_Captain'), test.id('Way_Ravi')]);
select public.save_expense(null, test.id('m_way'), 60000, 'ground', null, test.id('Way_Captain'), 'all', '[]'::jsonb);
select public.finalize_match(test.id('m_way'));

-- Ravi says he paid ₹100 by Google Pay (with a UTR), then ₹100 in cash.
select test.login('c9f00000-0000-0000-0000-000000000002');
insert into test.ids select 'claim_upi', public.claim_payment(test.id('team_way'), 10000, 'upi', 'gpay', '731512000001');
insert into test.ids select 'claim_cash', public.claim_payment(test.id('team_way'), 10000, 'cash', null, null);
select test.eq((select paid_at from public.payments where id = test.id('claim_upi')) is not null, true, 'claim: time locked');
create temp table way_before as select id, paid_at, amount_paise from public.payments where id in (test.id('claim_upi'), test.id('claim_cash'));
grant select on way_before to authenticated;

-- A player can't approve his own claim, with or without a method.
select test.expect_error(format($q$select public.confirm_payment(%L, 'cash')$q$, test.id('claim_upi')), 'only the captain or treasurer');

-- Only UPI or cash.
select test.login('c9f00000-0000-0000-0000-000000000001');
select test.expect_error(format($q$select public.confirm_payment(%L, 'write_off')$q$, test.id('claim_upi')), 'Pick UPI or cash');

-- He picked Google Pay but handed over cash: approved as cash, app and UTR cleared, amount and time unchanged.
select public.confirm_payment(test.id('claim_upi'), 'cash');
select test.eq((select status::text || '/' || method::text || '/' || coalesce(pay_app, '-') || '/' || coalesce(utr, '-')
                  from public.payments where id = test.id('claim_upi')), 'confirmed/cash/-/-', 'upi claim approved as cash');
select test.eq((select p.paid_at = b.paid_at and p.amount_paise = b.amount_paise from public.payments p join way_before b using (id)
                 where p.id = test.id('claim_upi')), true, 'as cash: amount and payment time unchanged');
-- The UTR is free again (it never moved money).
select test.eq((select count(*) from public.payments where utr = '731512000001'), 0::bigint, 'as cash: UTR cleared');

-- He said cash but paid by UPI: approved as UPI, app unknown ("Other UPI app").
select public.confirm_payment(test.id('claim_cash'), 'upi');
select test.eq((select status::text || '/' || method::text || '/' || coalesce(pay_app, '-')
                  from public.payments where id = test.id('claim_cash')), 'confirmed/upi/other_upi', 'cash claim approved as UPI');
select test.eq((select p.paid_at = b.paid_at from public.payments p join way_before b using (id)
                 where p.id = test.id('claim_cash')), true, 'as UPI: payment time unchanged');

-- The change is in the audit log: who approved, from what, to what.
reset role;
select test.eq((select count(*) from public.audit_log
                 where entity = 'payments' and entity_id = test.id('claim_upi') and action = 'update'
                   and details->'before'->>'method' = 'upi' and details->'after'->>'method' = 'cash'
                   and actor_id = test.id('Way_Captain')), 1::bigint, 'audit: method change logged with who');
set role authenticated;

-- Same method, or none: approves exactly as before.
select test.login('c9f00000-0000-0000-0000-000000000002');
insert into test.ids select 'claim_same', public.claim_payment(test.id('team_way'), 5000, 'upi', 'phonepe', '731512000002');
select test.login('c9f00000-0000-0000-0000-000000000001');
select public.confirm_payment(test.id('claim_same'), 'upi');
select test.eq((select method::text || '/' || pay_app || '/' || utr from public.payments where id = test.id('claim_same')),
  'upi/phonepe/731512000002', 'same method: unchanged');

-- Already approved: can't be approved again.
select test.expect_error(format($q$select public.confirm_payment(%L, 'upi')$q$, test.id('claim_upi')), 'Only pending payments can be confirmed');

reset role;

\echo 'approve_with_method_test.sql: all checks passed'
