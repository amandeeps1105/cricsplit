-- Save once (28 Dec 2026): the same form sent again never saves a cost or a payment twice. Uses the test helpers.
\set QUIET on
set client_min_messages = warning;

insert into auth.users (id, phone, phone_confirmed_at, last_sign_in_at, raw_user_meta_data) values
  ('5a4e0000-0000-0000-0000-000000000001', '919311950001', now(), now(), '{"full_name":"Once Captain"}'),
  ('5a4e0000-0000-0000-0000-000000000002', '919311950002', now(), now(), '{"full_name":"Once Ravi"}');
insert into test.ids select replace(full_name, ' ', '_'), id from public.profiles where auth_user_id::text like '5a4e0000-%';
-- Makes everything saved so far look a minute old, so the 15-second check isn't what stops a repeat.
create or replace function test.minute_later() returns void language sql security definer as $$
  update public.expenses set created_at = created_at - interval '1 minute' where team_id = test.id('team_once');
  update public.payments set created_at = created_at - interval '1 minute' where team_id = test.id('team_once');
$$;
create or replace function test.with_key(p text) returns void language sql as $$
  select set_config('request.headers', case when p is null then '{}' else jsonb_build_object('x-save-key', p)::text end, false);
$$;
grant execute on all functions in schema test to authenticated;

set role authenticated;
select test.login('5a4e0000-0000-0000-0000-000000000001');
insert into test.ids select 'team_once', public.create_team('Once XI');
select public.add_player(test.id('team_once'), 'Once Ravi', '9311950002');
insert into test.ids select 'm_once', public.create_match(test.id('team_once'), current_date, 'Once CC', 'Ground 1', array[test.id('Once_Captain'), test.id('Once_Ravi')]);

-- A cost: the same number again gives the first one back, a minute later too.
select test.with_key('11111111-1111-4111-8111-111111111111');
insert into test.ids select 'once_cost_1', public.save_expense(null, test.id('m_once'), 90000, 'ground', null, test.id('Once_Captain'), 'all', '[]'::jsonb);
select test.minute_later();
select test.eq(public.save_expense(null, test.id('m_once'), 90000, 'ground', null, test.id('Once_Captain'), 'all', '[]'::jsonb), test.id('once_cost_1'), 'cost: same number, the first one back');
select test.eq((select count(*) from public.expenses where match_id = test.id('m_once')), 1::bigint, 'cost: only one');
-- Changed in between: refused in words, never lost silently.
select test.expect_error(format($q$select public.save_expense(null, %L, 95000, 'ground', null, %L, 'all', '[]'::jsonb)$q$, test.id('m_once'), test.id('Once_Captain')),
  'already saved with the details you entered first');
-- Another number: a real second cost of the same amount is fine.
select test.with_key('22222222-2222-4222-8222-222222222222');
insert into test.ids select 'once_cost_2', public.save_expense(null, test.id('m_once'), 90000, 'ground', null, test.id('Once_Captain'), 'all', '[]'::jsonb);
select test.eq((select count(*) from public.expenses where match_id = test.id('m_once')), 2::bigint, 'cost: another form, another cost');
-- Deleted since: saved as new.
select public.delete_expense(test.id('once_cost_2'));
insert into test.ids select 'once_cost_3', public.save_expense(null, test.id('m_once'), 90000, 'ground', null, test.id('Once_Captain'), 'all', '[]'::jsonb);
select test.eq(test.id('once_cost_3') <> test.id('once_cost_2') and exists (select 1 from public.expenses where id = test.id('once_cost_3')), true, 'cost: deleted since, added as new');
-- Changing a cost that exists isn't affected by the number.
select test.eq(public.save_expense(test.id('once_cost_3'), test.id('m_once'), 60000, 'ground', null, test.id('Once_Captain'), 'all', '[]'::jsonb), test.id('once_cost_3'), 'cost: an edit still saves');
select test.eq((select amount_paise from public.expenses where id = test.id('once_cost_3')), 60000::bigint, 'cost: with the new amount');
select public.finalize_match(test.id('m_once'));

-- A payment in cash. Ravi owes 750.
select test.with_key('33333333-3333-4333-8333-333333333333');
insert into test.ids select 'once_pay_1', public.record_payment(test.id('team_once'), test.id('Once_Ravi'), 20000, 'in', 'cash', '2026-12-20 06:30+00');
select test.eq(public.tell_once(test.id('once_pay_1')), true, 'payment: the player is told');
select test.minute_later();
select test.eq(public.record_payment(test.id('team_once'), test.id('Once_Ravi'), 20000, 'in', 'cash', '2026-12-20 06:31:07+00'), test.id('once_pay_1'), 'payment: same number, the first one back');
select test.eq(public.tell_once(test.id('once_pay_1')), false, 'payment: not told twice');
select test.eq((select count(*) from public.payments where team_id = test.id('team_once') and method = 'cash'), 1::bigint, 'payment: only one');
-- No number, or a silly one (older apps): as before, a minute later is a new payment.
select test.with_key('not-a-number');
insert into test.ids select 'once_pay_2', public.record_payment(test.id('team_once'), test.id('Once_Ravi'), 20000, 'in', 'cash', '2026-12-20 06:30+00');
select test.eq(test.id('once_pay_2') <> test.id('once_pay_1'), true, 'payment: without a number, a new one');
select test.eq(public.tell_once(test.id('once_pay_2')), true, 'payment: without a number, told');

-- Somebody else's number is his own: it never opens another person's save, and roles are still checked first.
select test.login('5a4e0000-0000-0000-0000-000000000002');
select test.with_key('33333333-3333-4333-8333-333333333333');
select test.expect_error(format($q$select public.record_payment(%L, %L, 20000, 'in', 'cash', '2026-12-20 06:30+00')$q$, test.id('team_once'), test.id('Once_Ravi')),
  'Only the captain or treasurer can record payments');
-- The list itself can't be read, and its helpers can't be called.
select test.expect_error('select * from public.save_keys', 'permission denied');
select test.expect_error($q$select public.saved_before('payment', 'x')$q$, 'permission denied');
select test.expect_error($q$select public.remember_save('payment', 'x', gen_random_uuid())$q$, 'permission denied');
reset role;
select test.with_key(null);
select 'save_once_test.sql: all checks passed';
